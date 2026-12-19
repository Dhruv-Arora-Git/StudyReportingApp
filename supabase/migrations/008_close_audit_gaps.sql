-- ============================================================================
-- Study League: 008_close_audit_gaps.sql
-- 1. Lower daily study cap from 24h (1440m) to 18h (1080m)
-- 2. Enforce min 2h / max 18h daily target and apply target edits starting
--    tomorrow (v_today + 1) for existing users
-- 3. Block conflicting Streak Freeze, Target Flex Pass, and Sick Day on the
--    same date (bidirectional)
-- ============================================================================

-- 1. Study Reports 18h (1080m) Daily Cap
ALTER TABLE public.study_reports
  DROP CONSTRAINT IF EXISTS study_reports_duration_minutes_check;

ALTER TABLE public.study_reports
  ADD CONSTRAINT study_reports_duration_minutes_check
  CHECK (duration_minutes > 0 AND duration_minutes <= 1080);

CREATE OR REPLACE FUNCTION public.validate_study_report_before_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := public.app_today_ist();
  v_settings public.app_settings;
  v_is_admin boolean := public.is_admin();
  v_existing_minutes integer := 0;
  v_duplicate_exists boolean := false;
BEGIN
  SELECT * INTO v_settings FROM public.app_settings WHERE id = 1;

  IF TG_OP = 'DELETE' THEN
    IF NOT v_is_admin AND OLD.created_at < now() - make_interval(hours => v_settings.report_edit_window_hours) THEN
      RAISE EXCEPTION 'Edit/delete window (% hours) has expired for this study report.', v_settings.report_edit_window_hours;
    END IF;
    RETURN OLD;
  END IF;

  IF NEW.study_date > v_today THEN
    RAISE EXCEPTION 'Study date cannot be in the future (IST).';
  END IF;

  IF NOT v_is_admin AND NEW.study_date < (v_today - v_settings.max_backdate_days) THEN
    RAISE EXCEPTION 'Cannot submit or move study reports older than % days.', v_settings.max_backdate_days;
  END IF;

  IF TG_OP = 'UPDATE' AND NOT v_is_admin THEN
    IF OLD.created_at < now() - make_interval(hours => v_settings.report_edit_window_hours) THEN
      RAISE EXCEPTION 'Edit window (% hours) has expired for this study report.', v_settings.report_edit_window_hours;
    END IF;
    IF NEW.user_id IS DISTINCT FROM OLD.user_id THEN
      RAISE EXCEPTION 'Cannot reassign study report owner.';
    END IF;
  END IF;

  -- Total daily minutes cannot exceed 18h (1080m)
  SELECT COALESCE(SUM(sr.duration_minutes), 0)
  INTO v_existing_minutes
  FROM public.study_reports sr
  WHERE sr.user_id = NEW.user_id
    AND sr.study_date = NEW.study_date
    AND (TG_OP = 'INSERT' OR sr.id <> NEW.id);

  IF (v_existing_minutes + NEW.duration_minutes) > 1080 THEN
    RAISE EXCEPTION 'Total study duration for % cannot exceed 18 hours (1080 minutes).', NEW.study_date;
  END IF;

  -- Prevent accidental duplicate submissions within 10 minutes
  IF TG_OP = 'INSERT' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.study_reports sr
      WHERE sr.user_id = NEW.user_id
        AND sr.study_date = NEW.study_date
        AND sr.duration_minutes = NEW.duration_minutes
        AND lower(trim(sr.subject)) = lower(trim(NEW.subject))
        AND lower(trim(sr.description)) = lower(trim(NEW.description))
        AND sr.created_at >= now() - interval '10 minutes'
    ) INTO v_duplicate_exists;

    IF v_duplicate_exists THEN
      RAISE EXCEPTION 'Duplicate study report detected. Please wait or modify the session details.';
    END IF;
  END IF;

  NEW.subject := trim(NEW.subject);
  NEW.description := trim(NEW.description);
  IF NEW.notes IS NOT NULL THEN
    NEW.notes := NULLIF(trim(NEW.notes), '');
  END IF;

  RETURN NEW;
END;
$$;

-- 2. Close Daily Target Lowering Loophole (min 2h, max 18h, effective tomorrow)
CREATE OR REPLACE FUNCTION public.update_own_profile(
  p_full_name text,
  p_prep_category text,
  p_daily_target_hours numeric,
  p_target_exam text,
  p_avatar_color text DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_today date := public.app_today_ist();
  v_has_prior_target boolean := false;
  v_effective_date date;
  v_rounded_target numeric(4,2) := round(p_daily_target_hours, 2);
  v_today_target numeric(4,2);
  v_row public.profiles;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_daily_target_hours < 2 OR p_daily_target_hours > 18 THEN
    RAISE EXCEPTION 'Daily target must be between 2 and 18 hours.';
  END IF;

  IF p_prep_category NOT IN ('full_time', 'job_prep') THEN
    RAISE EXCEPTION 'Invalid preparation category.';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.target_history
    WHERE user_id = v_uid AND effective_from <= v_today
  ) INTO v_has_prior_target;

  v_effective_date := CASE WHEN v_has_prior_target THEN (v_today + 1) ELSE v_today END;

  INSERT INTO public.target_history (user_id, daily_target_hours, effective_from, changed_by)
  VALUES (v_uid, v_rounded_target, v_effective_date, v_uid)
  ON CONFLICT (user_id, effective_from)
  DO UPDATE SET
    daily_target_hours = EXCLUDED.daily_target_hours,
    changed_by = EXCLUDED.changed_by,
    created_at = now();

  v_today_target := CASE
    WHEN v_has_prior_target THEN COALESCE(public.get_target_for_date(v_uid, v_today), v_rounded_target)
    ELSE v_rounded_target
  END;

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.profiles
  SET full_name = trim(p_full_name),
      prep_category = p_prep_category,
      daily_target_hours = v_today_target,
      target_exam = trim(p_target_exam),
      avatar_color = COALESCE(p_avatar_color, avatar_color)
  WHERE id = v_uid
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Profile not found.';
  END IF;

  RETURN v_row;
END;
$$;

-- 3. Block Conflicting Perks & Sick Days on the Same Date (Bidirectional)
CREATE OR REPLACE FUNCTION public.use_perk(
  p_item_id text,
  p_target_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_today date := public.app_today_ist();
  v_inv public.user_inventory;
  v_penalty_tx public.sparks_transactions;
  v_new_balance integer;
BEGIN
  IF v_user_id IS NULL OR NOT (public.is_approved_active_user() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Access denied.';
  END IF;

  IF p_target_date > v_today + 7 OR p_target_date < v_today - 14 THEN
    RAISE EXCEPTION 'Selected date is outside the allowed perk window.';
  END IF;

  SELECT * INTO v_inv
  FROM public.user_inventory
  WHERE user_id = v_user_id AND item_id = p_item_id
  FOR UPDATE;

  IF NOT FOUND OR v_inv.quantity <= 0 THEN
    RAISE EXCEPTION 'You do not have any % in your inventory.', p_item_id;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.perk_usages
    WHERE user_id = v_user_id AND item_id = p_item_id AND target_date = p_target_date
  ) THEN
    RAISE EXCEPTION 'This perk is already active for %.', p_target_date;
  END IF;

  IF p_item_id IN ('streak_freeze', 'target_flex') THEN
    IF EXISTS (
      SELECT 1 FROM public.perk_usages
      WHERE user_id = v_user_id
        AND item_id IN ('streak_freeze', 'target_flex')
        AND target_date = p_target_date
    ) THEN
      RAISE EXCEPTION 'A Streak Freeze or Target Flex Pass is already active on %.', p_target_date;
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.sick_days
      WHERE user_id = v_user_id
        AND sick_date = p_target_date
        AND status = 'approved'
    ) THEN
      RAISE EXCEPTION 'Cannot apply % on % because an approved Sick Day is already active.', p_item_id, p_target_date;
    END IF;
  END IF;

  IF p_item_id = 'penalty_waiver' THEN
    SELECT * INTO v_penalty_tx
    FROM public.sparks_transactions
    WHERE user_id = v_user_id
      AND transaction_type = 'missed_penalty'
      AND reference_date = p_target_date
      AND is_reversed = false
    ORDER BY created_at DESC
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'No active missed-report penalty found for %.', p_target_date;
    END IF;

    UPDATE public.sparks_transactions
    SET is_reversed = true,
        reversed_by = v_user_id,
        reversed_at = now(),
        reversal_reason = 'Waived with Missed-Report Waiver perk'
    WHERE id = v_penalty_tx.id;

    INSERT INTO public.sparks_transactions (
      user_id,
      amount,
      transaction_type,
      reference_date,
      reference_id,
      description,
      created_by
    )
    VALUES (
      v_user_id,
      ABS(v_penalty_tx.amount),
      'admin_reversal',
      p_target_date,
      v_penalty_tx.id::text,
      format('Penalty waived for %s', p_target_date),
      v_user_id
    );
  END IF;

  INSERT INTO public.perk_usages (user_id, item_id, target_date)
  VALUES (v_user_id, p_item_id, p_target_date);

  UPDATE public.user_inventory
  SET quantity = quantity - 1,
      updated_at = now()
  WHERE id = v_inv.id;

  IF p_item_id = 'target_flex' THEN
    PERFORM public.reconcile_sparks_for_date(v_user_id, p_target_date);
  END IF;

  PERFORM public.recalculate_user_streaks_and_badges(v_user_id);

  v_new_balance := public.sync_user_sparks_balance(v_user_id);

  RETURN jsonb_build_object(
    'item_id', p_item_id,
    'target_date', p_target_date,
    'new_balance', v_new_balance
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_current_sick_date()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := public.app_today_ist();
BEGIN
  IF NOT public.is_admin() THEN
    IF TG_OP = 'INSERT' OR NEW.sick_date IS DISTINCT FROM OLD.sick_date THEN
      IF NEW.sick_date <> v_today THEN
        RAISE EXCEPTION 'Backdated and future sick days are not allowed. You can only declare a sick day for the current study day.';
      END IF;
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.perk_usages pu
    WHERE pu.user_id = NEW.user_id
      AND pu.target_date = NEW.sick_date
      AND pu.item_id IN ('streak_freeze', 'target_flex')
  ) THEN
    RAISE EXCEPTION 'Cannot declare a Sick Day on % because a Streak Freeze or Target Flex Pass is already active.', NEW.sick_date;
  END IF;

  RETURN NEW;
END;
$$;
