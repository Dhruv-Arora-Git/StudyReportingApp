-- ============================================================================
-- Study League: 004_admin_rpcs.sql
-- Backend-enforced Admin Operations with Audit Trail
-- ============================================================================

-- 1. Approve Pending User (assigns a random unused unisex icon if none set)
CREATE OR REPLACE FUNCTION public.admin_approve_user(p_user_id uuid)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_row public.profiles;
  v_icon_pool text[] := ARRAY[
    'icon:compass','icon:rocket','icon:atom','icon:mountain',
    'icon:feather','icon:zap','icon:gem','icon:orbit',
    'icon:flame','icon:sprout','icon:waves','icon:sparkles'
  ];
  v_picked_icon text;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required.';
  END IF;

  SELECT icon INTO v_picked_icon
  FROM unnest(v_icon_pool) AS icon
  WHERE icon NOT IN (
    SELECT avatar_url FROM public.profiles
    WHERE avatar_url IS NOT NULL AND id <> p_user_id
  )
  ORDER BY random()
  LIMIT 1;

  IF v_picked_icon IS NULL THEN
    v_picked_icon := v_icon_pool[1 + floor(random() * array_length(v_icon_pool, 1))::integer];
  END IF;

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.profiles
  SET status = 'approved',
      is_active = true,
      rejection_reason = NULL,
      approved_at = COALESCE(approved_at, now()),
      approved_by = v_admin,
      avatar_url = COALESCE(avatar_url, v_picked_icon)
  WHERE id = p_user_id
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'User not found.';
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_user_id, entity_type, entity_id, details)
  VALUES (v_admin, 'approve_user', p_user_id, 'profile', p_user_id::text, jsonb_build_object('full_name', v_row.full_name, 'avatar_url', v_row.avatar_url));

  RETURN v_row;
END;
$$;

-- 2. Reject Pending User
CREATE OR REPLACE FUNCTION public.admin_reject_user(p_user_id uuid, p_reason text DEFAULT NULL)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_row public.profiles;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required.';
  END IF;

  IF p_user_id = v_admin THEN
    RAISE EXCEPTION 'Admins cannot reject their own account.';
  END IF;

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.profiles
  SET status = 'rejected',
      rejection_reason = NULLIF(trim(p_reason), '')
  WHERE id = p_user_id
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'User not found.';
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_user_id, entity_type, entity_id, details)
  VALUES (v_admin, 'reject_user', p_user_id, 'profile', p_user_id::text, jsonb_build_object('reason', p_reason));

  RETURN v_row;
END;
$$;

-- 3. Deactivate / Reactivate Account
CREATE OR REPLACE FUNCTION public.admin_set_user_active(p_user_id uuid, p_is_active boolean)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_row public.profiles;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required.';
  END IF;

  IF p_user_id = v_admin AND NOT p_is_active THEN
    RAISE EXCEPTION 'Admins cannot deactivate their own account.';
  END IF;

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.profiles
  SET is_active = p_is_active
  WHERE id = p_user_id
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'User not found.';
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_user_id, entity_type, entity_id, details)
  VALUES (
    v_admin,
    CASE WHEN p_is_active THEN 'reactivate_user' ELSE 'deactivate_user' END,
    p_user_id,
    'profile',
    p_user_id::text,
    jsonb_build_object('is_active', p_is_active)
  );

  RETURN v_row;
END;
$$;

-- 4. Edit Student Details (Category, Target, Exam, Name, Role)
CREATE OR REPLACE FUNCTION public.admin_update_student(
  p_user_id uuid,
  p_full_name text,
  p_prep_category text,
  p_daily_target_hours numeric,
  p_target_exam text,
  p_role text DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_today date := public.app_today_ist();
  v_old public.profiles;
  v_row public.profiles;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required.';
  END IF;

  IF p_daily_target_hours <= 0 OR p_daily_target_hours > 24 THEN
    RAISE EXCEPTION 'Daily target must be between 0.25 and 24 hours.';
  END IF;

  IF p_prep_category NOT IN ('full_time', 'job_prep') THEN
    RAISE EXCEPTION 'Invalid preparation category.';
  END IF;

  SELECT * INTO v_old FROM public.profiles WHERE id = p_user_id;
  IF v_old.id IS NULL THEN
    RAISE EXCEPTION 'User not found.';
  END IF;

  IF p_role IS NOT NULL AND p_role NOT IN ('student', 'admin') THEN
    RAISE EXCEPTION 'Invalid role.';
  END IF;

  IF p_user_id = v_admin AND p_role = 'student' THEN
    RAISE EXCEPTION 'Admins cannot demote themselves.';
  END IF;

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.profiles
  SET full_name = trim(p_full_name),
      prep_category = p_prep_category,
      daily_target_hours = round(p_daily_target_hours, 2),
      target_exam = trim(p_target_exam),
      role = COALESCE(p_role, role)
  WHERE id = p_user_id
  RETURNING * INTO v_row;

  IF round(p_daily_target_hours, 2) IS DISTINCT FROM v_old.daily_target_hours THEN
    INSERT INTO public.target_history (user_id, daily_target_hours, effective_from, changed_by)
    VALUES (p_user_id, round(p_daily_target_hours, 2), v_today, v_admin)
    ON CONFLICT (user_id, effective_from)
    DO UPDATE SET
      daily_target_hours = EXCLUDED.daily_target_hours,
      changed_by = EXCLUDED.changed_by,
      created_at = now();

    PERFORM public.reconcile_sparks_for_date(p_user_id, v_today);
    PERFORM public.recalculate_user_streaks_and_badges(p_user_id);
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_user_id, entity_type, entity_id, details)
  VALUES (
    v_admin,
    'update_student',
    p_user_id,
    'profile',
    p_user_id::text,
    jsonb_build_object(
      'old_target', v_old.daily_target_hours,
      'new_target', v_row.daily_target_hours,
      'old_category', v_old.prep_category,
      'new_category', v_row.prep_category,
      'target_exam', v_row.target_exam
    )
  );

  RETURN v_row;
END;
$$;

-- 5. Reverse a SPARKS Transaction with Audit Trail
CREATE OR REPLACE FUNCTION public.admin_reverse_sparks_transaction(
  p_transaction_id uuid,
  p_reason text
)
RETURNS public.sparks_transactions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_orig public.sparks_transactions;
  v_reversal public.sparks_transactions;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required.';
  END IF;

  IF char_length(trim(COALESCE(p_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'Please provide a clear reversal reason.';
  END IF;

  SELECT * INTO v_orig FROM public.sparks_transactions WHERE id = p_transaction_id FOR UPDATE;
  IF v_orig.id IS NULL THEN
    RAISE EXCEPTION 'Transaction not found.';
  END IF;

  IF v_orig.is_reversed THEN
    RAISE EXCEPTION 'This transaction has already been reversed.';
  END IF;

  IF v_orig.transaction_type = 'admin_reversal' THEN
    RAISE EXCEPTION 'Cannot reverse an admin reversal entry.';
  END IF;

  UPDATE public.sparks_transactions
  SET is_reversed = true,
      reversed_by = v_admin,
      reversed_at = now(),
      reversal_reason = trim(p_reason)
  WHERE id = p_transaction_id;

  INSERT INTO public.sparks_transactions (
    user_id, amount, transaction_type, reference_date, reference_id, description, created_by
  ) VALUES (
    v_orig.user_id,
    -v_orig.amount,
    'admin_reversal',
    v_orig.reference_date,
    'reversal:' || v_orig.id::text,
    format('Admin reversal (%s): %s', trim(p_reason), v_orig.description),
    v_admin
  )
  RETURNING * INTO v_reversal;

  PERFORM public.sync_user_sparks_balance(v_orig.user_id);

  INSERT INTO public.admin_audit_logs (admin_id, action, target_user_id, entity_type, entity_id, details)
  VALUES (
    v_admin,
    'reverse_sparks_transaction',
    v_orig.user_id,
    'sparks_transaction',
    p_transaction_id::text,
    jsonb_build_object('original_amount', v_orig.amount, 'reversal_amount', -v_orig.amount, 'reason', trim(p_reason))
  );

  RETURN v_reversal;
END;
$$;

-- 6. Manual Admin SPARKS Adjustment with Audit Trail
CREATE OR REPLACE FUNCTION public.admin_adjust_sparks(
  p_user_id uuid,
  p_amount integer,
  p_reason text
)
RETURNS public.sparks_transactions
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_tx public.sparks_transactions;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required.';
  END IF;

  IF p_amount = 0 THEN
    RAISE EXCEPTION 'Adjustment amount cannot be zero.';
  END IF;

  IF char_length(trim(COALESCE(p_reason, ''))) < 3 THEN
    RAISE EXCEPTION 'Please provide a reason for the SPARKS adjustment.';
  END IF;

  INSERT INTO public.sparks_transactions (
    user_id, amount, transaction_type, reference_date, description, created_by
  ) VALUES (
    p_user_id,
    p_amount,
    'admin_adjustment',
    public.app_today_ist(),
    format('Admin adjustment: %s', trim(p_reason)),
    v_admin
  )
  RETURNING * INTO v_tx;

  PERFORM public.sync_user_sparks_balance(p_user_id);

  INSERT INTO public.admin_audit_logs (admin_id, action, target_user_id, entity_type, entity_id, details)
  VALUES (
    v_admin,
    'adjust_sparks',
    p_user_id,
    'sparks_transaction',
    v_tx.id::text,
    jsonb_build_object('amount', p_amount, 'reason', trim(p_reason))
  );

  RETURN v_tx;
END;
$$;

-- 7. Override Sick Day Declaration
CREATE OR REPLACE FUNCTION public.admin_override_sick_day(
  p_sick_day_id uuid,
  p_status text,
  p_admin_note text DEFAULT NULL
)
RETURNS public.sick_days
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_row public.sick_days;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required.';
  END IF;

  IF p_status NOT IN ('approved', 'overridden_rejected') THEN
    RAISE EXCEPTION 'Invalid sick day status.';
  END IF;

  UPDATE public.sick_days
  SET status = p_status,
      reviewed_by = v_admin,
      reviewed_at = now(),
      admin_note = NULLIF(trim(p_admin_note), '')
  WHERE id = p_sick_day_id
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Sick day record not found.';
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_user_id, entity_type, entity_id, details)
  VALUES (
    v_admin,
    'override_sick_day',
    v_row.user_id,
    'sick_day',
    v_row.id::text,
    jsonb_build_object('sick_date', v_row.sick_date, 'status', p_status, 'admin_note', p_admin_note)
  );

  RETURN v_row;
END;
$$;

-- 8. Update SPARKS & App Settings
CREATE OR REPLACE FUNCTION public.admin_update_settings(
  p_sparks_per_hour integer,
  p_sparks_per_report integer,
  p_sparks_daily_target_bonus integer,
  p_sparks_streak_7 integer,
  p_sparks_streak_15 integer,
  p_sparks_streak_30 integer,
  p_sparks_streak_100 integer,
  p_sparks_missed_penalty integer,
  p_report_edit_window_hours integer,
  p_max_backdate_days integer
)
RETURNS public.app_settings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_row public.app_settings;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required.';
  END IF;

  UPDATE public.app_settings
  SET sparks_per_hour = p_sparks_per_hour,
      sparks_per_report = p_sparks_per_report,
      sparks_daily_target_bonus = p_sparks_daily_target_bonus,
      sparks_streak_7 = p_sparks_streak_7,
      sparks_streak_15 = p_sparks_streak_15,
      sparks_streak_30 = p_sparks_streak_30,
      sparks_streak_100 = p_sparks_streak_100,
      sparks_missed_penalty = p_sparks_missed_penalty,
      report_edit_window_hours = p_report_edit_window_hours,
      max_backdate_days = p_max_backdate_days,
      updated_by = v_admin
  WHERE id = 1
  RETURNING * INTO v_row;

  INSERT INTO public.admin_audit_logs (admin_id, action, entity_type, entity_id, details)
  VALUES (v_admin, 'update_settings', 'app_settings', '1', to_jsonb(v_row));

  RETURN v_row;
END;
$$;

-- 9. Update Achievement Rule
CREATE OR REPLACE FUNCTION public.admin_update_achievement_rule(
  p_id text,
  p_name text,
  p_description text,
  p_threshold numeric,
  p_is_active boolean
)
RETURNS public.achievements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_row public.achievements;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required.';
  END IF;

  UPDATE public.achievements
  SET name = trim(p_name),
      description = trim(p_description),
      threshold = p_threshold,
      is_active = p_is_active
  WHERE id = p_id
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Achievement not found.';
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, entity_type, entity_id, details)
  VALUES (
    v_admin,
    'update_achievement_rule',
    'achievement',
    p_id,
    jsonb_build_object('name', v_row.name, 'threshold', v_row.threshold, 'is_active', v_row.is_active)
  );

  RETURN v_row;
END;
$$;

-- 10. Manual Admin Trigger for Missed Report Evaluation
CREATE OR REPLACE FUNCTION public.admin_run_missed_reports(p_date date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin uuid := auth.uid();
  v_result jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required.';
  END IF;

  v_result := public.process_missed_reports(p_date);

  INSERT INTO public.admin_audit_logs (admin_id, action, entity_type, entity_id, details)
  VALUES (v_admin, 'run_missed_reports', 'daily_evaluation', COALESCE(p_date::text, 'yesterday'), v_result);

  RETURN v_result;
END;
$$;

-- 11. Daily Reporting Compliance Summary for Admin
CREATE OR REPLACE FUNCTION public.admin_get_compliance_summary(p_date date DEFAULT NULL)
RETURNS TABLE (
  user_id uuid,
  full_name text,
  prep_category text,
  target_exam text,
  daily_target numeric,
  reported_hours numeric,
  completion_pct numeric,
  report_count bigint,
  is_sick_day boolean,
  compliance_status text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_date date := COALESCE(p_date, public.app_today_ist());
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required.';
  END IF;

  RETURN QUERY
  SELECT
    p.id AS user_id,
    p.full_name,
    p.prep_category,
    p.target_exam,
    public.get_target_for_date(p.id, v_date) AS daily_target,
    COALESCE(round(SUM(sr.duration_minutes)::numeric / 60.0, 2), 0.00) AS reported_hours,
    CASE
      WHEN public.get_target_for_date(p.id, v_date) > 0 THEN
        round((COALESCE(SUM(sr.duration_minutes)::numeric / 60.0, 0) / public.get_target_for_date(p.id, v_date)) * 100.0, 1)
      ELSE 0
    END AS completion_pct,
    COUNT(sr.id) AS report_count,
    EXISTS (
      SELECT 1 FROM public.sick_days sd
      WHERE sd.user_id = p.id AND sd.sick_date = v_date AND sd.status = 'approved'
    ) AS is_sick_day,
    CASE
      WHEN EXISTS (
        SELECT 1 FROM public.sick_days sd
        WHERE sd.user_id = p.id AND sd.sick_date = v_date AND sd.status = 'approved'
      ) THEN 'sick_day'
      WHEN COUNT(sr.id) = 0 THEN 'missing'
      WHEN COALESCE(round(SUM(sr.duration_minutes)::numeric / 60.0, 2), 0) >= public.get_target_for_date(p.id, v_date) THEN 'target_met'
      WHEN COALESCE(round(SUM(sr.duration_minutes)::numeric / 60.0, 2), 0) >= round(public.get_target_for_date(p.id, v_date) * 0.5, 2) THEN 'streak_safe'
      ELSE 'below_threshold'
    END AS compliance_status
  FROM public.profiles p
  LEFT JOIN public.study_reports sr ON sr.user_id = p.id AND sr.study_date = v_date
  WHERE p.status = 'approved' AND p.is_active = true
  GROUP BY p.id, p.full_name, p.prep_category, p.target_exam
  ORDER BY reported_hours DESC, p.full_name ASC;
END;
$$;

-- Grants for authenticated users (every function verifies is_admin() internally)
REVOKE ALL ON FUNCTION public.admin_approve_user(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_reject_user(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_user_active(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_update_student(uuid, text, text, numeric, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_reverse_sparks_transaction(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_adjust_sparks(uuid, integer, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_override_sick_day(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_update_settings(integer, integer, integer, integer, integer, integer, integer, integer, integer, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_update_achievement_rule(text, text, text, numeric, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_run_missed_reports(date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_get_compliance_summary(date) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.admin_approve_user(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reject_user(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_user_active(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_student(uuid, text, text, numeric, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reverse_sparks_transaction(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_sparks(uuid, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_override_sick_day(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_settings(integer, integer, integer, integer, integer, integer, integer, integer, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_achievement_rule(text, text, text, numeric, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_run_missed_reports(date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_get_compliance_summary(date) TO authenticated;
