-- ============================================================================
-- Study League: 005_daily_achievements_and_reactions.sql
-- Additive-only migration: daily_achievements, study_reactions, and updated get_leaderboard
-- Safe to run on production without altering existing stored data.
-- ============================================================================

-- 1. Standalone Daily Achievements (1 editable summary per user per IST study day)
CREATE TABLE IF NOT EXISTS public.daily_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  study_date date NOT NULL DEFAULT public.app_today_ist(),
  content text NOT NULL DEFAULT '' CHECK (char_length(content) <= 1500),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, study_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_achievements_user_date
  ON public.daily_achievements(user_id, study_date DESC);

DROP TRIGGER IF EXISTS trg_daily_achievements_updated_at ON public.daily_achievements;
CREATE TRIGGER trg_daily_achievements_updated_at
  BEFORE UPDATE ON public.daily_achievements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.daily_achievements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "daily_achievements_select" ON public.daily_achievements;
CREATE POLICY "daily_achievements_select" ON public.daily_achievements
  FOR SELECT TO authenticated
  USING (public.is_approved_active_user() OR public.is_admin());

DROP POLICY IF EXISTS "daily_achievements_insert_own" ON public.daily_achievements;
CREATE POLICY "daily_achievements_insert_own" ON public.daily_achievements
  FOR INSERT TO authenticated
  WITH CHECK (public.is_approved_active_user() AND auth.uid() = user_id);

DROP POLICY IF EXISTS "daily_achievements_update_own" ON public.daily_achievements;
CREATE POLICY "daily_achievements_update_own" ON public.daily_achievements
  FOR UPDATE TO authenticated
  USING (public.is_approved_active_user() AND auth.uid() = user_id)
  WITH CHECK (public.is_approved_active_user() AND auth.uid() = user_id);

-- 2. Lightweight Peer Reactions on Leaderboard (fire / clap per day)
CREATE TABLE IF NOT EXISTS public.study_reactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reactor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reaction_date date NOT NULL DEFAULT public.app_today_ist(),
  reaction_type text NOT NULL CHECK (reaction_type IN ('fire', 'clap')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reactor_id, target_user_id, reaction_date, reaction_type)
);

CREATE INDEX IF NOT EXISTS idx_study_reactions_target_date
  ON public.study_reactions(target_user_id, reaction_date);

ALTER TABLE public.study_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "study_reactions_select" ON public.study_reactions;
CREATE POLICY "study_reactions_select" ON public.study_reactions
  FOR SELECT TO authenticated
  USING (public.is_approved_active_user() OR public.is_admin());

DROP POLICY IF EXISTS "study_reactions_insert_own" ON public.study_reactions;
CREATE POLICY "study_reactions_insert_own" ON public.study_reactions
  FOR INSERT TO authenticated
  WITH CHECK (public.is_approved_active_user() AND auth.uid() = reactor_id);

DROP POLICY IF EXISTS "study_reactions_delete_own" ON public.study_reactions;
CREATE POLICY "study_reactions_delete_own" ON public.study_reactions
  FOR DELETE TO authenticated
  USING (public.is_approved_active_user() AND auth.uid() = reactor_id);

-- 3. Update get_leaderboard to include daily_achievements + legacy study_reports.notes
DROP FUNCTION IF EXISTS public.get_leaderboard(text, text, date, date);

CREATE OR REPLACE FUNCTION public.get_leaderboard(
  p_mode text DEFAULT 'daily',
  p_category text DEFAULT 'all',
  p_start_date date DEFAULT NULL,
  p_end_date date DEFAULT NULL
)
RETURNS TABLE (
  rank bigint,
  user_id uuid,
  full_name text,
  avatar_url text,
  avatar_color text,
  prep_category text,
  target_exam text,
  period_hours numeric,
  daily_target_hours numeric,
  completion_pct numeric,
  current_streak integer,
  longest_streak integer,
  total_study_hours numeric,
  sparks_balance integer,
  is_sick_today boolean,
  badges jsonb,
  day_achievements text[]
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := public.app_today_ist();
  v_start date;
  v_end date;
BEGIN
  IF NOT (public.is_approved_active_user() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Access denied: account pending approval or inactive.';
  END IF;

  IF p_mode = 'daily' THEN
    v_start := v_today;
    v_end := v_today;
  ELSIF p_mode = 'yesterday' THEN
    v_start := v_today - 1;
    v_end := v_today - 1;
  ELSIF p_mode = 'weekly' THEN
    v_start := date_trunc('week', v_today::timestamp)::date;
    v_end := v_start + 6;
  ELSIF p_mode = 'monthly' THEN
    v_start := date_trunc('month', v_today::timestamp)::date;
    v_end := (date_trunc('month', v_today::timestamp) + interval '1 month - 1 day')::date;
  ELSIF p_mode = 'yearly' THEN
    v_start := date_trunc('year', v_today::timestamp)::date;
    v_end := (date_trunc('year', v_today::timestamp) + interval '1 year - 1 day')::date;
  ELSIF p_mode = 'custom' THEN
    v_start := COALESCE(p_start_date, v_today - 6);
    v_end := COALESCE(p_end_date, v_today);
    IF v_end < v_start THEN
      RAISE EXCEPTION 'Custom end date must be on or after start date.';
    END IF;
  ELSE
    RAISE EXCEPTION 'Invalid leaderboard mode: %', p_mode;
  END IF;

  RETURN QUERY
  WITH student_hours AS (
    SELECT
      p.id,
      p.full_name,
      p.avatar_url,
      p.avatar_color,
      p.prep_category,
      p.target_exam,
      COALESCE(round((SELECT SUM(sr.duration_minutes)::numeric / 60.0
                      FROM public.study_reports sr
                      WHERE sr.user_id = p.id
                        AND sr.study_date BETWEEN v_start AND v_end), 2), 0.00) AS p_hours,
      public.get_target_for_date(p.id, v_start) AS today_target,
      p.current_streak,
      p.longest_streak,
      p.total_study_hours,
      p.sparks_balance,
      EXISTS (
        SELECT 1 FROM public.sick_days sd
        WHERE sd.user_id = p.id AND sd.sick_date = v_start AND sd.status = 'approved'
      ) AS sick_today,
      COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', a.id,
            'name', a.name,
            'description', a.description,
            'category', a.category,
            'icon_key', a.icon_key,
            'earned_date', ua.earned_date
          )
          ORDER BY a.sort_order ASC, ua.earned_at ASC
        )
        FROM public.user_achievements ua
        JOIN public.achievements a ON a.id = ua.achievement_id
        WHERE ua.user_id = p.id
      ), '[]'::jsonb) AS user_badges,
      CASE
        WHEN p_mode IN ('daily', 'yesterday') THEN ARRAY(
          SELECT val FROM (
            SELECT trim(da.content) AS val, 0 AS ord, da.updated_at AS ts
            FROM public.daily_achievements da
            WHERE da.user_id = p.id
              AND da.study_date = v_start
              AND trim(da.content) <> ''
            UNION ALL
            SELECT trim(sr.notes) AS val, 1 AS ord, sr.created_at AS ts
            FROM public.study_reports sr
            WHERE sr.user_id = p.id
              AND sr.study_date = v_start
              AND sr.notes IS NOT NULL
              AND trim(sr.notes) <> ''
          ) combined
          ORDER BY ord ASC, ts ASC
        )
        ELSE ARRAY[]::text[]
      END AS day_ach
    FROM public.profiles p
    WHERE p.status = 'approved'
      AND p.is_active = true
      AND (p_category = 'all' OR p.prep_category = p_category)
  )
  SELECT
    ROW_NUMBER() OVER (
      ORDER BY sh.p_hours DESC, sh.current_streak DESC, sh.total_study_hours DESC, lower(sh.full_name) ASC, sh.id ASC
    ) AS rank,
    sh.id AS user_id,
    sh.full_name,
    sh.avatar_url,
    sh.avatar_color,
    sh.prep_category,
    sh.target_exam,
    sh.p_hours AS period_hours,
    CASE WHEN p_mode IN ('daily', 'yesterday') THEN sh.today_target ELSE NULL END AS daily_target_hours,
    CASE
      WHEN p_mode IN ('daily', 'yesterday') AND sh.today_target > 0
        THEN round((sh.p_hours / sh.today_target) * 100.0, 1)
      ELSE NULL
    END AS completion_pct,
    sh.current_streak,
    sh.longest_streak,
    sh.total_study_hours,
    sh.sparks_balance,
    sh.sick_today AS is_sick_today,
    sh.user_badges AS badges,
    sh.day_ach AS day_achievements
  FROM student_hours sh
  ORDER BY sh.p_hours DESC, sh.current_streak DESC, sh.total_study_hours DESC, lower(sh.full_name) ASC, sh.id ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.get_leaderboard(text, text, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_leaderboard(text, text, date, date) TO authenticated;
