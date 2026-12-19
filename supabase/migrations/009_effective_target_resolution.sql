-- ============================================================================
-- Study League: 009_effective_target_resolution.sql
-- Single source of truth for effective daily target resolution at 3:00 AM IST
-- ============================================================================

CREATE OR REPLACE FUNCTION public.get_effective_target_hours(
  p_user_id uuid,
  p_date date DEFAULT NULL
)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.get_target_for_date(p_user_id, COALESCE(p_date, public.app_today_ist()));
$$;

REVOKE ALL ON FUNCTION public.get_effective_target_hours(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_effective_target_hours(uuid, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_public_profile(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := public.app_today_ist();
  v_week_start date := date_trunc('week', v_today::timestamp)::date;
  v_month_start date := date_trunc('month', v_today::timestamp)::date;
  v_profile jsonb;
  v_rank bigint;
  v_today_hours numeric;
  v_week_hours numeric;
  v_month_hours numeric;
  v_today_target numeric;
  v_badges jsonb;
  v_reports jsonb;
  v_sick_days jsonb;
BEGIN
  IF NOT (public.is_approved_active_user() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Access denied: account pending approval or inactive.';
  END IF;

  v_today_target := public.get_effective_target_hours(p_user_id, v_today);

  SELECT jsonb_build_object(
    'id', p.id,
    'full_name', p.full_name,
    'prep_category', p.prep_category,
    'daily_target_hours', v_today_target,
    'target_exam', p.target_exam,
    'avatar_url', p.avatar_url,
    'avatar_color', p.avatar_color,
    'equipped_frame', p.equipped_frame,
    'equipped_flair', p.equipped_flair,
    'role', p.role,
    'sparks_balance', p.sparks_balance,
    'lifetime_sparks', p.lifetime_sparks,
    'current_streak', p.current_streak,
    'longest_streak', p.longest_streak,
    'total_study_hours', p.total_study_hours,
    'approved_at', p.approved_at,
    'created_at', p.created_at
  )
  INTO v_profile
  FROM public.profiles p
  WHERE p.id = p_user_id AND p.status = 'approved' AND p.is_active = true;

  IF v_profile IS NULL THEN
    RAISE EXCEPTION 'Student profile not found or inactive.';
  END IF;

  SELECT COALESCE(round(SUM(duration_minutes)::numeric / 60.0, 2), 0)
  INTO v_today_hours
  FROM public.study_reports
  WHERE user_id = p_user_id AND study_date = v_today;

  SELECT COALESCE(round(SUM(duration_minutes)::numeric / 60.0, 2), 0)
  INTO v_week_hours
  FROM public.study_reports
  WHERE user_id = p_user_id AND study_date BETWEEN v_week_start AND v_week_start + 6;

  SELECT COALESCE(round(SUM(duration_minutes)::numeric / 60.0, 2), 0)
  INTO v_month_hours
  FROM public.study_reports
  WHERE user_id = p_user_id AND study_date >= v_month_start AND study_date <= v_today;

  SELECT lb.rank INTO v_rank
  FROM public.get_leaderboard('daily', 'all', NULL, NULL) lb
  WHERE lb.user_id = p_user_id;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', a.id,
      'name', a.name,
      'description', a.description,
      'category', a.category,
      'icon_key', a.icon_key,
      'earned_date', ua.earned_date,
      'earned_at', ua.earned_at
    ) ORDER BY a.sort_order ASC
  ), '[]'::jsonb)
  INTO v_badges
  FROM public.user_achievements ua
  JOIN public.achievements a ON a.id = ua.achievement_id
  WHERE ua.user_id = p_user_id;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', sr.id,
      'study_date', sr.study_date,
      'duration_minutes', sr.duration_minutes,
      'duration_hours', sr.duration_hours,
      'subject', sr.subject,
      'description', sr.description,
      'notes', sr.notes,
      'session_time', sr.session_time,
      'created_at', sr.created_at
    ) ORDER BY sr.study_date DESC, sr.created_at DESC
  ), '[]'::jsonb)
  INTO v_reports
  FROM (
    SELECT * FROM public.study_reports
    WHERE user_id = p_user_id
    ORDER BY study_date DESC, created_at DESC
    LIMIT 60
  ) sr;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', sd.id,
      'sick_date', sd.sick_date,
      'status', sd.status,
      'reason', sd.reason
    ) ORDER BY sd.sick_date DESC
  ), '[]'::jsonb)
  INTO v_sick_days
  FROM public.sick_days sd
  WHERE sd.user_id = p_user_id AND sd.status = 'approved';

  RETURN jsonb_build_object(
    'profile', v_profile,
    'current_rank', v_rank,
    'stats', jsonb_build_object(
      'today_hours', v_today_hours,
      'today_target', v_today_target,
      'week_hours', v_week_hours,
      'month_hours', v_month_hours
    ),
    'badges', v_badges,
    'reports', v_reports,
    'sick_days', v_sick_days
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_profile(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_public_profile(uuid) TO authenticated;
