-- ============================================================================
-- Study League: 002_rls_and_auth.sql
-- Auth triggers, RLS policies, validation triggers, and profile security
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Security Helper Functions
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.role = 'admin'
      AND p.status = 'approved'
      AND p.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_approved_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.id = auth.uid()
      AND p.status = 'approved'
      AND p.is_active = true
  );
$$;

-- Recreate public_profiles view gated to approved active users / admins
CREATE OR REPLACE VIEW public.public_profiles AS
SELECT
  p.id,
  p.full_name,
  p.prep_category,
  p.daily_target_hours,
  p.target_exam,
  p.avatar_url,
  p.avatar_color,
  p.role,
  p.status,
  p.is_active,
  p.sparks_balance,
  p.current_streak,
  p.longest_streak,
  p.total_study_hours,
  p.approved_at,
  p.created_at
FROM public.profiles p
WHERE p.status = 'approved'
  AND p.is_active = true
  AND (public.is_approved_active_user() OR public.is_admin());

REVOKE ALL ON public.public_profiles FROM PUBLIC, anon;
GRANT SELECT ON public.public_profiles TO authenticated;

-- ----------------------------------------------------------------------------
-- Auth User Created Trigger -> Pending Profile + Initial Target History
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name text;
  v_prep_category text;
  v_daily_target numeric(4,2);
  v_target_exam text;
  v_colors text[] := ARRAY['#6366F1', '#8B5CF6', '#06B6D4', '#10B981', '#EC4899', '#3B82F6', '#14B8A6', '#F59E0B'];
  v_color text;
  v_today date := public.app_today_ist();
BEGIN
  v_full_name := COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(NEW.email, '@', 1));
  v_prep_category := CASE
    WHEN NEW.raw_user_meta_data ->> 'prep_category' IN ('full_time', 'job_prep')
      THEN NEW.raw_user_meta_data ->> 'prep_category'
    ELSE 'full_time'
  END;

  BEGIN
    v_daily_target := COALESCE((NEW.raw_user_meta_data ->> 'daily_target_hours')::numeric(4,2), 6.0);
  EXCEPTION WHEN OTHERS THEN
    v_daily_target := 6.0;
  END;
  IF v_daily_target <= 0 OR v_daily_target > 24 THEN
    v_daily_target := 6.0;
  END IF;

  v_target_exam := COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'target_exam'), ''), 'Competitive Exam');
  v_color := v_colors[1 + (abs(hashtext(NEW.id::text)) % array_length(v_colors, 1))];

  INSERT INTO public.profiles (
    id, email, full_name, prep_category, daily_target_hours, target_exam,
    avatar_color, role, status, is_active
  )
  VALUES (
    NEW.id, NEW.email, v_full_name, v_prep_category, v_daily_target, v_target_exam,
    v_color, 'student', 'pending', true
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.target_history (user_id, daily_target_hours, effective_from, changed_by)
  VALUES (NEW.id, v_daily_target, v_today, NEW.id)
  ON CONFLICT (user_id, effective_from) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ----------------------------------------------------------------------------
-- Secure Initial Admin Promotion (CLI / SQL Editor / service_role ONLY)
-- Succeeds ONLY when 0 admins currently exist in profiles.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.promote_initial_admin(p_email text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin_count integer;
  v_user_id uuid;
BEGIN
  SELECT count(*) INTO v_admin_count FROM public.profiles WHERE role = 'admin';
  IF v_admin_count > 0 THEN
    RAISE EXCEPTION 'An admin account already exists. Use the Admin Dashboard to manage roles.';
  END IF;

  SELECT id INTO v_user_id
  FROM public.profiles
  WHERE lower(email) = lower(trim(p_email))
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No registered profile found for email: %', p_email;
  END IF;

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.profiles
  SET role = 'admin',
      status = 'approved',
      is_active = true,
      approved_at = COALESCE(approved_at, now()),
      approved_by = v_user_id
  WHERE id = v_user_id;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_user_id, entity_type, entity_id, details)
  VALUES (
    v_user_id,
    'initial_admin_promoted',
    v_user_id,
    'profile',
    v_user_id::text,
    jsonb_build_object('email', lower(trim(p_email)))
  );

  RETURN v_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.promote_initial_admin(text) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- Profile Sensitive Column Guard Trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_bypass text := current_setting('app.bypass_profile_guard', true);
BEGIN
  IF v_bypass = 'true' OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  IF NOT public.is_admin() THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.rejection_reason IS DISTINCT FROM OLD.rejection_reason
       OR NEW.is_active IS DISTINCT FROM OLD.is_active
       OR NEW.sparks_balance IS DISTINCT FROM OLD.sparks_balance
       OR NEW.current_streak IS DISTINCT FROM OLD.current_streak
       OR NEW.longest_streak IS DISTINCT FROM OLD.longest_streak
       OR NEW.total_study_hours IS DISTINCT FROM OLD.total_study_hours
       OR NEW.approved_at IS DISTINCT FROM OLD.approved_at
       OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR NEW.email IS DISTINCT FROM OLD.email THEN
      RAISE EXCEPTION 'Permission denied: cannot modify protected profile fields.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_profile_sensitive_columns ON public.profiles;
CREATE TRIGGER trg_protect_profile_sensitive_columns
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_profile_sensitive_columns();

-- Safe RPC for approved student to update their own editable profile & daily target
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
  v_row public.profiles;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_daily_target_hours <= 0 OR p_daily_target_hours > 24 THEN
    RAISE EXCEPTION 'Daily target must be between 0.25 and 24 hours.';
  END IF;

  IF p_prep_category NOT IN ('full_time', 'job_prep') THEN
    RAISE EXCEPTION 'Invalid preparation category.';
  END IF;

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.profiles
  SET full_name = trim(p_full_name),
      prep_category = p_prep_category,
      daily_target_hours = round(p_daily_target_hours, 2),
      target_exam = trim(p_target_exam),
      avatar_color = COALESCE(p_avatar_color, avatar_color)
  WHERE id = v_uid
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Profile not found.';
  END IF;

  INSERT INTO public.target_history (user_id, daily_target_hours, effective_from, changed_by)
  VALUES (v_uid, round(p_daily_target_hours, 2), v_today, v_uid)
  ON CONFLICT (user_id, effective_from)
  DO UPDATE SET
    daily_target_hours = EXCLUDED.daily_target_hours,
    changed_by = EXCLUDED.changed_by,
    created_at = now();

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.update_own_profile(text, text, numeric, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_own_profile(text, text, numeric, text, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- Study Reports Validation Trigger
-- ----------------------------------------------------------------------------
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
  v_has_sick_day boolean := false;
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

  -- Check approved sick day conflict
  SELECT EXISTS (
    SELECT 1 FROM public.sick_days sd
    WHERE sd.user_id = NEW.user_id
      AND sd.sick_date = NEW.study_date
      AND sd.status = 'approved'
  ) INTO v_has_sick_day;

  IF v_has_sick_day THEN
    RAISE EXCEPTION 'Cannot log study hours on % because it is marked as a Sick Day.', NEW.study_date;
  END IF;

  -- Total daily minutes cannot exceed 24h (1440m)
  SELECT COALESCE(SUM(sr.duration_minutes), 0)
  INTO v_existing_minutes
  FROM public.study_reports sr
  WHERE sr.user_id = NEW.user_id
    AND sr.study_date = NEW.study_date
    AND (TG_OP = 'INSERT' OR sr.id <> NEW.id);

  IF (v_existing_minutes + NEW.duration_minutes) > 1440 THEN
    RAISE EXCEPTION 'Total study duration for % cannot exceed 24 hours (1440 minutes).', NEW.study_date;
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

DROP TRIGGER IF EXISTS trg_validate_study_report_before_write ON public.study_reports;
CREATE TRIGGER trg_validate_study_report_before_write
  BEFORE INSERT OR UPDATE OR DELETE ON public.study_reports
  FOR EACH ROW EXECUTE FUNCTION public.validate_study_report_before_write();

-- ----------------------------------------------------------------------------
-- Sick Days Validation Trigger
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_sick_day_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := public.app_today_ist();
  v_settings public.app_settings;
  v_is_admin boolean := public.is_admin();
  v_has_reports boolean := false;
BEGIN
  SELECT * INTO v_settings FROM public.app_settings WHERE id = 1;

  IF NEW.sick_date > v_today THEN
    RAISE EXCEPTION 'Cannot mark a future date as a Sick Day.';
  END IF;

  IF NOT v_is_admin AND NEW.sick_date < (v_today - v_settings.max_backdate_days) THEN
    RAISE EXCEPTION 'Cannot declare a Sick Day more than % days in the past.', v_settings.max_backdate_days;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.study_reports sr
    WHERE sr.user_id = NEW.user_id
      AND sr.study_date = NEW.sick_date
  ) INTO v_has_reports;

  IF v_has_reports THEN
    RAISE EXCEPTION 'You already logged study reports for %. Delete them before marking a Sick Day.', NEW.sick_date;
  END IF;

  IF NOT v_is_admin THEN
    NEW.status := 'approved';
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    NEW.admin_note := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_sick_day_before_insert ON public.sick_days;
CREATE TRIGGER trg_validate_sick_day_before_insert
  BEFORE INSERT ON public.sick_days
  FOR EACH ROW EXECUTE FUNCTION public.validate_sick_day_before_insert();

-- ----------------------------------------------------------------------------
-- Enable RLS & Policies
-- ----------------------------------------------------------------------------
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.target_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.study_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sick_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sparks_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

-- PROFILES: users can only read their own full profile (with email); admins read all
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT TO authenticated
  USING (auth.uid() = id OR public.is_admin());

DROP POLICY IF EXISTS "profiles_update_own" ON public.profiles;
CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id OR public.is_admin())
  WITH CHECK (auth.uid() = id OR public.is_admin());

-- TARGET HISTORY
DROP POLICY IF EXISTS "target_history_select" ON public.target_history;
CREATE POLICY "target_history_select" ON public.target_history
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_approved_active_user() OR public.is_admin());

-- APP SETTINGS
DROP POLICY IF EXISTS "app_settings_select" ON public.app_settings;
CREATE POLICY "app_settings_select" ON public.app_settings
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "app_settings_update_admin" ON public.app_settings;
CREATE POLICY "app_settings_update_admin" ON public.app_settings
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- STUDY REPORTS
DROP POLICY IF EXISTS "study_reports_select" ON public.study_reports;
CREATE POLICY "study_reports_select" ON public.study_reports
  FOR SELECT TO authenticated
  USING (public.is_approved_active_user() OR public.is_admin());

DROP POLICY IF EXISTS "study_reports_insert_own" ON public.study_reports;
CREATE POLICY "study_reports_insert_own" ON public.study_reports
  FOR INSERT TO authenticated
  WITH CHECK (public.is_approved_active_user() AND auth.uid() = user_id);

DROP POLICY IF EXISTS "study_reports_update_own_or_admin" ON public.study_reports;
CREATE POLICY "study_reports_update_own_or_admin" ON public.study_reports
  FOR UPDATE TO authenticated
  USING ((public.is_approved_active_user() AND auth.uid() = user_id) OR public.is_admin())
  WITH CHECK ((public.is_approved_active_user() AND auth.uid() = user_id) OR public.is_admin());

DROP POLICY IF EXISTS "study_reports_delete_own_or_admin" ON public.study_reports;
CREATE POLICY "study_reports_delete_own_or_admin" ON public.study_reports
  FOR DELETE TO authenticated
  USING ((public.is_approved_active_user() AND auth.uid() = user_id) OR public.is_admin());

-- SICK DAYS
DROP POLICY IF EXISTS "sick_days_select" ON public.sick_days;
CREATE POLICY "sick_days_select" ON public.sick_days
  FOR SELECT TO authenticated
  USING (public.is_approved_active_user() OR public.is_admin());

DROP POLICY IF EXISTS "sick_days_insert_own" ON public.sick_days;
CREATE POLICY "sick_days_insert_own" ON public.sick_days
  FOR INSERT TO authenticated
  WITH CHECK (public.is_approved_active_user() AND auth.uid() = user_id);

DROP POLICY IF EXISTS "sick_days_update_admin" ON public.sick_days;
CREATE POLICY "sick_days_update_admin" ON public.sick_days
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "sick_days_delete_admin" ON public.sick_days;
CREATE POLICY "sick_days_delete_admin" ON public.sick_days
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- SPARKS TRANSACTIONS (read-only for users on own rows; admins read all; writes only via server functions)
DROP POLICY IF EXISTS "sparks_tx_select" ON public.sparks_transactions;
CREATE POLICY "sparks_tx_select" ON public.sparks_transactions
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

-- ACHIEVEMENTS CATALOG
DROP POLICY IF EXISTS "achievements_select" ON public.achievements;
CREATE POLICY "achievements_select" ON public.achievements
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "achievements_admin_write" ON public.achievements;
CREATE POLICY "achievements_admin_write" ON public.achievements
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- USER ACHIEVEMENTS
DROP POLICY IF EXISTS "user_achievements_select" ON public.user_achievements;
CREATE POLICY "user_achievements_select" ON public.user_achievements
  FOR SELECT TO authenticated
  USING (public.is_approved_active_user() OR public.is_admin());

-- DAILY EVALUATIONS
DROP POLICY IF EXISTS "daily_evaluations_select" ON public.daily_evaluations;
CREATE POLICY "daily_evaluations_select" ON public.daily_evaluations
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin());

-- ADMIN AUDIT LOGS
DROP POLICY IF EXISTS "admin_audit_logs_select" ON public.admin_audit_logs;
CREATE POLICY "admin_audit_logs_select" ON public.admin_audit_logs
  FOR SELECT TO authenticated
  USING (public.is_admin());
