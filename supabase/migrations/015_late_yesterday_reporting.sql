-- ============================================================================
-- Study League: 015_late_yesterday_reporting.sql
-- Allow students to submit a late study report for yesterday (v_today - 1)
-- at a cost of 50 SPARKS, earning 0 SPARKS for the late report while
-- recording hours and preserving/recalculating streaks.
-- ============================================================================

-- 1. Track late yesterday logs on study_reports
ALTER TABLE public.study_reports
  ADD COLUMN IF NOT EXISTS is_late_log boolean NOT NULL DEFAULT false;

-- 2. Allow 'late_report_fee' in sparks_transactions.transaction_type
ALTER TABLE public.sparks_transactions
  DROP CONSTRAINT IF EXISTS sparks_transactions_transaction_type_check;

ALTER TABLE public.sparks_transactions
  ADD CONSTRAINT sparks_transactions_transaction_type_check CHECK (
    transaction_type IN (
      'study_hours',
      'daily_report',
      'daily_target_bonus',
      'streak_milestone',
      'missed_penalty',
      'recalculation_adjustment',
      'admin_reversal',
      'admin_adjustment',
      'shop_purchase',
      'personal_reward',
      'late_report_fee'
    )
  );

-- 3. Keep direct inserts/updates locked to today unless inside submit_yesterday_study_report
CREATE OR REPLACE FUNCTION public.enforce_current_study_date()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := public.app_today_ist();
BEGIN
  IF public.is_admin() THEN
    RETURN NEW;
  END IF;

  IF current_setting('app.allow_yesterday_report', true) = 'true'
     AND TG_OP = 'INSERT'
     AND NEW.study_date = v_today - 1
     AND NEW.is_late_log = true THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' OR NEW.study_date IS DISTINCT FROM OLD.study_date THEN
    IF NEW.study_date <> v_today THEN
      RAISE EXCEPTION 'Backdated and future study logs are not allowed. You can only log sessions for the current study day.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 4. Exclude late yesterday logs (is_late_log = true) from earning SPARKS
CREATE OR REPLACE FUNCTION public.reconcile_sparks_for_date(p_user_id uuid, p_date date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.app_settings;
  v_is_approved boolean := false;
  v_minutes integer := 0;
  v_hours_decimal numeric := 0;
  v_target numeric := 0;
  v_exp_hours integer := 0;
  v_exp_report integer := 0;
  v_exp_bonus integer := 0;
  v_cur_hours integer := 0;
  v_cur_report integer := 0;
  v_cur_bonus integer := 0;
  v_delta integer := 0;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('sparks:' || p_user_id::text || ':' || p_date::text));

  SELECT status = 'approved' AND is_active = true
  INTO v_is_approved
  FROM public.profiles
  WHERE id = p_user_id;

  IF NOT COALESCE(v_is_approved, false) THEN
    RETURN;
  END IF;

  SELECT * INTO v_settings FROM public.app_settings WHERE id = 1;

  -- Only on-time reports (is_late_log = false) earn SPARKS
  SELECT COALESCE(SUM(duration_minutes), 0)::integer
  INTO v_minutes
  FROM public.study_reports
  WHERE user_id = p_user_id
    AND study_date = p_date
    AND is_late_log = false;

  v_hours_decimal := round((v_minutes::numeric / 60.0), 2);
  v_target := public.get_target_for_date(p_user_id, p_date);

  IF v_minutes > 0 THEN
    v_exp_hours := floor(v_minutes / 60)::integer * v_settings.sparks_per_hour;
    v_exp_report := v_settings.sparks_per_report;
    IF v_hours_decimal >= v_target THEN
      v_exp_bonus := v_settings.sparks_daily_target_bonus;
    END IF;
  END IF;

  SELECT COALESCE(SUM(amount), 0)::integer INTO v_cur_hours
  FROM public.sparks_transactions
  WHERE user_id = p_user_id AND reference_date = p_date
    AND transaction_type = 'study_hours' AND is_reversed = false;

  SELECT COALESCE(SUM(amount), 0)::integer INTO v_cur_report
  FROM public.sparks_transactions
  WHERE user_id = p_user_id AND reference_date = p_date
    AND transaction_type = 'daily_report' AND is_reversed = false;

  SELECT COALESCE(SUM(amount), 0)::integer INTO v_cur_bonus
  FROM public.sparks_transactions
  WHERE user_id = p_user_id AND reference_date = p_date
    AND transaction_type = 'daily_target_bonus' AND is_reversed = false;

  v_delta := v_exp_hours - v_cur_hours;
  IF v_delta <> 0 THEN
    INSERT INTO public.sparks_transactions (
      user_id, amount, transaction_type, reference_date, description
    ) VALUES (
      p_user_id,
      v_delta,
      'study_hours',
      p_date,
      CASE
        WHEN v_delta > 0 THEN format('Completed study hours on %s', p_date)
        ELSE format('Adjusted study hours reward on %s', p_date)
      END
    );
  END IF;

  v_delta := v_exp_report - v_cur_report;
  IF v_delta <> 0 THEN
    INSERT INTO public.sparks_transactions (
      user_id, amount, transaction_type, reference_date, description
    ) VALUES (
      p_user_id,
      v_delta,
      'daily_report',
      p_date,
      CASE
        WHEN v_delta > 0 THEN format('Daily study report submitted for %s', p_date)
        ELSE format('Removed daily report reward for %s', p_date)
      END
    );
  END IF;

  v_delta := v_exp_bonus - v_cur_bonus;
  IF v_delta <> 0 THEN
    INSERT INTO public.sparks_transactions (
      user_id, amount, transaction_type, reference_date, description
    ) VALUES (
      p_user_id,
      v_delta,
      'daily_target_bonus',
      p_date,
      CASE
        WHEN v_delta > 0 THEN format('Daily study target completed on %s', p_date)
        ELSE format('Removed daily target bonus for %s after report edit', p_date)
      END
    );
  END IF;
END;
$$;

-- 5. Atomic RPC to submit a late report for yesterday (costs 50 SPARKS, 0 SPARKS earned, streak preserved)
CREATE OR REPLACE FUNCTION public.submit_yesterday_study_report(
  p_duration_minutes integer,
  p_subject text,
  p_description text,
  p_session_time time DEFAULT '23:59:00'::time
)
RETURNS public.study_reports
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_profile public.profiles;
  v_today date := public.app_today_ist();
  v_yesterday date := v_today - 1;
  v_existing_minutes integer := 0;
  v_fee constant integer := 50;
  v_report public.study_reports;
BEGIN
  IF v_user_id IS NULL OR NOT (public.is_approved_active_user() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Access denied: approved active account required.';
  END IF;

  SELECT * INTO v_profile
  FROM public.profiles
  WHERE id = v_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found.';
  END IF;

  IF v_profile.sparks_balance < v_fee THEN
    RAISE EXCEPTION 'Insufficient SPARKS balance (% needed, % available).', v_fee, v_profile.sparks_balance;
  END IF;

  IF p_duration_minutes IS NULL OR p_duration_minutes <= 0 OR p_duration_minutes > 1080 THEN
    RAISE EXCEPTION 'Study duration must be between 1 and 1080 minutes (18 hours).';
  END IF;

  SELECT COALESCE(SUM(duration_minutes), 0)::integer
  INTO v_existing_minutes
  FROM public.study_reports
  WHERE user_id = v_user_id
    AND study_date = v_yesterday;

  IF v_existing_minutes + p_duration_minutes > 1080 THEN
    RAISE EXCEPTION 'Daily study limit is 18 hours (1080 minutes). You already logged % minutes for %.', v_existing_minutes, v_yesterday;
  END IF;

  -- Deduct 50 SPARKS fee atomically
  INSERT INTO public.sparks_transactions (
    user_id,
    amount,
    transaction_type,
    reference_date,
    description,
    created_by
  ) VALUES (
    v_user_id,
    -v_fee,
    'late_report_fee',
    v_yesterday,
    format('Late study report fee for %s', v_yesterday),
    v_user_id
  );

  -- Insert yesterday study report with is_late_log = true (0 SPARKS earned, streak recalculated)
  PERFORM set_config('app.allow_yesterday_report', 'true', true);

  INSERT INTO public.study_reports (
    user_id,
    study_date,
    duration_minutes,
    subject,
    description,
    session_time,
    is_late_log
  ) VALUES (
    v_user_id,
    v_yesterday,
    p_duration_minutes,
    COALESCE(NULLIF(trim(p_subject), ''), 'General Study'),
    COALESCE(NULLIF(trim(p_description), ''), 'Study session'),
    COALESCE(p_session_time, '23:59:00'::time),
    true
  )
  RETURNING * INTO v_report;

  RETURN v_report;
END;
$$;
