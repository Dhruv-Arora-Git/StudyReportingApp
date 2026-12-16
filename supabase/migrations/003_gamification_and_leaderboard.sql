-- ============================================================================
-- Study League: 003_gamification_and_leaderboard.sql
-- SPARKS ledger, streaks, badges, missed-report evaluation, and leaderboards
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Sync SPARKS Balance on Profile
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sync_user_sparks_balance(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance integer;
BEGIN
  SELECT COALESCE(SUM(amount), 0)::integer
  INTO v_balance
  FROM public.sparks_transactions
  WHERE user_id = p_user_id;

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.profiles
  SET sparks_balance = v_balance
  WHERE id = p_user_id;

  RETURN v_balance;
END;
$$;

-- ----------------------------------------------------------------------------
-- 2. Reconcile Per-Day Study SPARKS (Handles add, edit, delete cleanly)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reconcile_sparks_for_date(p_user_id uuid, p_date date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.app_settings;
  v_is_sick boolean := false;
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

  SELECT EXISTS (
    SELECT 1 FROM public.sick_days
    WHERE user_id = p_user_id AND sick_date = p_date AND status = 'approved'
  ) INTO v_is_sick;

  SELECT COALESCE(SUM(duration_minutes), 0)::integer
  INTO v_minutes
  FROM public.study_reports
  WHERE user_id = p_user_id AND study_date = p_date;

  v_hours_decimal := round((v_minutes::numeric / 60.0), 2);
  v_target := public.get_target_for_date(p_user_id, p_date);

  IF NOT v_is_sick AND v_minutes > 0 THEN
    v_exp_hours := floor(v_minutes / 60)::integer * v_settings.sparks_per_hour;
    v_exp_report := v_settings.sparks_per_report;
    IF v_hours_decimal >= v_target THEN
      v_exp_bonus := v_settings.sparks_daily_target_bonus;
    END IF;
  END IF;

  -- Current non-reversed earned amounts for this date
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

  -- Reconcile study_hours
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
        WHEN v_delta > 0 THEN format('Completed study hours on %s (+%s SPARKS)', p_date, v_delta)
        ELSE format('Adjusted study hours reward on %s (%s SPARKS)', p_date, v_delta)
      END
    );
  END IF;

  -- Reconcile daily_report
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

  -- Reconcile daily_target_bonus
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

-- ----------------------------------------------------------------------------
-- 3. Recalculate User Streaks, Milestone SPARKS, Total Hours & Badges
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.recalculate_user_streaks_and_badges(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := public.app_today_ist();
  v_profile public.profiles;
  v_settings public.app_settings;
  v_join_date date;
  v_earliest_report date;
  v_start_date date;
  v_total_hours numeric(10,2) := 0;

  v_running_streak integer := 0;
  v_longest_streak integer := 0;
  v_run_start date := NULL;
  v_qualifying_days integer := 0;

  v_hit_100 boolean := false;
  v_hit_150 boolean := false;
  v_hit_100_date date := NULL;
  v_hit_150_date date := NULL;
  v_comeback boolean := false;
  v_comeback_date date := NULL;
  v_perfect_week boolean := false;
  v_perfect_week_date date := NULL;
  v_early_bird_date date := NULL;
  v_night_owl_date date := NULL;

  v_prev_missed boolean := false;
  v_has_prev_day boolean := false;
  v_qualifies boolean := false;
  v_full_target boolean := false;
  v_hours_dec numeric := 0;

  rec RECORD;
  v_milestone integer;
  v_milestone_reward integer;
  v_earned_ids text[] := ARRAY[]::text[];
  v_badge record;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('recalc:' || p_user_id::text));

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;
  IF v_profile.id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO v_settings FROM public.app_settings WHERE id = 1;

  v_join_date := (COALESCE(v_profile.approved_at, v_profile.created_at) AT TIME ZONE 'Asia/Kolkata')::date;

  SELECT min(study_date), COALESCE(round(SUM(duration_minutes)::numeric / 60.0, 2), 0)
  INTO v_earliest_report, v_total_hours
  FROM public.study_reports
  WHERE user_id = p_user_id;

  v_start_date := LEAST(v_join_date, COALESCE(v_earliest_report, v_join_date));
  IF v_start_date > v_today THEN
    v_start_date := v_today;
  END IF;

  -- Walk day-by-day from start date to today (IST)
  FOR rec IN
    WITH days AS (
      SELECT g::date AS d
      FROM generate_series(v_start_date, v_today, interval '1 day') g
    ),
    rep AS (
      SELECT study_date, COALESCE(SUM(duration_minutes), 0)::integer AS mins
      FROM public.study_reports
      WHERE user_id = p_user_id
      GROUP BY study_date
    ),
    sick AS (
      SELECT sick_date
      FROM public.sick_days
      WHERE user_id = p_user_id AND status = 'approved'
    )
    SELECT
      days.d,
      COALESCE(rep.mins, 0) AS mins,
      (sick.sick_date IS NOT NULL) AS is_sick,
      public.get_target_for_date(p_user_id, days.d) AS target
    FROM days
    LEFT JOIN rep ON rep.study_date = days.d
    LEFT JOIN sick ON sick.sick_date = days.d
    ORDER BY days.d ASC
  LOOP
    v_hours_dec := round((rec.mins::numeric / 60.0), 2);
    v_qualifies := (NOT rec.is_sick) AND (v_hours_dec >= round(rec.target * 0.5, 2));
    v_full_target := (NOT rec.is_sick) AND (v_hours_dec >= rec.target);

    IF rec.is_sick THEN
      -- Sick day preserves existing streak without counting as a qualifying day
      v_prev_missed := false;
    ELSIF v_qualifies THEN
      IF v_running_streak = 0 THEN
        v_run_start := rec.d;
      END IF;
      v_running_streak := v_running_streak + 1;
      v_qualifying_days := v_qualifying_days + 1;
      IF v_running_streak > v_longest_streak THEN
        v_longest_streak := v_running_streak;
      END IF;

      -- Check streak milestone SPARKS idempotently
      IF v_profile.status = 'approved' AND v_profile.is_active THEN
        FOREACH v_milestone IN ARRAY ARRAY[7, 15, 30, 100] LOOP
          IF v_running_streak = v_milestone THEN
            v_milestone_reward := CASE v_milestone
              WHEN 7 THEN v_settings.sparks_streak_7
              WHEN 15 THEN v_settings.sparks_streak_15
              WHEN 30 THEN v_settings.sparks_streak_30
              WHEN 100 THEN v_settings.sparks_streak_100
              ELSE 0
            END;
            IF v_milestone_reward > 0 THEN
              INSERT INTO public.sparks_transactions (
                user_id, amount, transaction_type, reference_date, reference_id, description
              ) VALUES (
                p_user_id,
                v_milestone_reward,
                'streak_milestone',
                rec.d,
                format('streak:%s:%s', v_milestone, v_run_start),
                format('%s-day study streak milestone reached!', v_milestone)
              )
              ON CONFLICT DO NOTHING;
            END IF;
          END IF;
        END LOOP;
      END IF;

      IF v_full_target THEN
        IF NOT v_hit_100 THEN
          v_hit_100 := true;
          v_hit_100_date := rec.d;
        END IF;
        IF v_has_prev_day AND v_prev_missed AND NOT v_comeback THEN
          v_comeback := true;
          v_comeback_date := rec.d;
        END IF;
      END IF;

      IF (NOT rec.is_sick) AND (v_hours_dec >= round(rec.target * 1.5, 2)) AND NOT v_hit_150 THEN
        v_hit_150 := true;
        v_hit_150_date := rec.d;
      END IF;

      v_prev_missed := false;
    ELSE
      -- Day did not qualify
      IF rec.d < v_today THEN
        v_running_streak := 0;
        v_run_start := NULL;
        -- Missed reporting day for Comeback King: 0 minutes logged on an active post-join day
        IF rec.d >= v_join_date AND rec.mins = 0 THEN
          v_prev_missed := true;
        ELSE
          v_prev_missed := false;
        END IF;
      END IF;
    END IF;

    v_has_prev_day := true;
  END LOOP;

  -- Check Perfect Week (Mon-Sun 7/7 days at 100%+ target)
  WITH day_stats AS (
    SELECT
      g::date AS d,
      COALESCE((SELECT SUM(duration_minutes) FROM public.study_reports sr WHERE sr.user_id = p_user_id AND sr.study_date = g::date), 0) AS mins,
      EXISTS (SELECT 1 FROM public.sick_days sd WHERE sd.user_id = p_user_id AND sd.sick_date = g::date AND sd.status = 'approved') AS is_sick,
      public.get_target_for_date(p_user_id, g::date) AS target
    FROM generate_series(v_start_date, v_today, interval '1 day') g
  ),
  weeks AS (
    SELECT
      date_trunc('week', d::timestamp)::date AS wk_start,
      COUNT(*) FILTER (WHERE NOT is_sick AND round(mins::numeric / 60.0, 2) >= target) AS full_days
    FROM day_stats
    GROUP BY 1
  )
  SELECT (wk_start + 6)
  INTO v_perfect_week_date
  FROM weeks
  WHERE full_days = 7
  ORDER BY wk_start ASC
  LIMIT 1;

  v_perfect_week := (v_perfect_week_date IS NOT NULL);

  -- Early Bird & Night Owl
  SELECT min(study_date) INTO v_early_bird_date
  FROM public.study_reports
  WHERE user_id = p_user_id AND session_time < '07:00:00'::time;

  SELECT min(study_date) INTO v_night_owl_date
  FROM public.study_reports
  WHERE user_id = p_user_id AND session_time >= '22:00:00'::time;

  -- Update profile metrics
  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.profiles
  SET total_study_hours = v_total_hours,
      current_streak = v_running_streak,
      longest_streak = v_longest_streak
  WHERE id = p_user_id;

  -- Evaluate active achievements against rules
  FOR v_badge IN SELECT * FROM public.achievements WHERE is_active = true LOOP
    IF (v_badge.id = 'IGNITION' AND v_total_hours >= v_badge.threshold)
       OR (v_badge.id = 'MOMENTUM' AND v_total_hours >= v_badge.threshold)
       OR (v_badge.id = 'POWERHOUSE' AND v_total_hours >= v_badge.threshold)
       OR (v_badge.id = 'UNSTOPPABLE' AND v_total_hours >= v_badge.threshold)
       OR (v_badge.id = 'LEGEND' AND v_total_hours >= v_badge.threshold)
       OR (v_badge.id = 'MYTHIC' AND v_total_hours >= v_badge.threshold)
       OR (v_badge.id = 'ON_FIRE' AND v_longest_streak >= v_badge.threshold)
       OR (v_badge.id = 'CHARGED' AND v_longest_streak >= v_badge.threshold)
       OR (v_badge.id = 'UNBREAKABLE' AND v_longest_streak >= v_badge.threshold)
       OR (v_badge.id = 'ETERNAL_FLAME' AND v_longest_streak >= v_badge.threshold)
       OR (v_badge.id = 'TARGET_CRUSHER' AND v_hit_100)
       OR (v_badge.id = 'OVERDRIVE' AND v_hit_150)
       OR (v_badge.id = 'SCHOLAR' AND v_qualifying_days >= v_badge.threshold)
       OR (v_badge.id = 'PERFECT_WEEK' AND v_perfect_week)
       OR (v_badge.id = 'EARLY_BIRD' AND v_early_bird_date IS NOT NULL)
       OR (v_badge.id = 'NIGHT_OWL' AND v_night_owl_date IS NOT NULL)
       OR (v_badge.id = 'COMEBACK_KING' AND v_comeback)
    THEN
      v_earned_ids := array_append(v_earned_ids, v_badge.id);
      INSERT INTO public.user_achievements (user_id, achievement_id, earned_date)
      VALUES (
        p_user_id,
        v_badge.id,
        COALESCE(
          CASE v_badge.id
            WHEN 'TARGET_CRUSHER' THEN v_hit_100_date
            WHEN 'OVERDRIVE' THEN v_hit_150_date
            WHEN 'PERFECT_WEEK' THEN v_perfect_week_date
            WHEN 'EARLY_BIRD' THEN v_early_bird_date
            WHEN 'NIGHT_OWL' THEN v_night_owl_date
            WHEN 'COMEBACK_KING' THEN v_comeback_date
            ELSE v_today
          END,
          v_today
        )
      )
      ON CONFLICT (user_id, achievement_id) DO NOTHING;
    END IF;
  END LOOP;

  -- Remove badges that are no longer valid after edits/deletions (preserve CONSISTENCY_KING)
  DELETE FROM public.user_achievements
  WHERE user_id = p_user_id
    AND achievement_id <> 'CONSISTENCY_KING'
    AND NOT (achievement_id = ANY(v_earned_ids));

  PERFORM public.sync_user_sparks_balance(p_user_id);
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Triggers on study_reports & sick_days to Keep Everything Synced
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_study_report_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.reconcile_sparks_for_date(NEW.user_id, NEW.study_date);
    PERFORM public.recalculate_user_streaks_and_badges(NEW.user_id);
  ELSIF TG_OP = 'UPDATE' THEN
    PERFORM public.reconcile_sparks_for_date(OLD.user_id, OLD.study_date);
    IF NEW.study_date <> OLD.study_date THEN
      PERFORM public.reconcile_sparks_for_date(NEW.user_id, NEW.study_date);
    END IF;
    PERFORM public.recalculate_user_streaks_and_badges(NEW.user_id);
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.reconcile_sparks_for_date(OLD.user_id, OLD.study_date);
    PERFORM public.recalculate_user_streaks_and_badges(OLD.user_id);
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_study_report_gamification ON public.study_reports;
CREATE TRIGGER trg_study_report_gamification
  AFTER INSERT OR UPDATE OR DELETE ON public.study_reports
  FOR EACH ROW EXECUTE FUNCTION public.handle_study_report_change();

CREATE OR REPLACE FUNCTION public.handle_sick_day_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
    PERFORM public.reconcile_sparks_for_date(NEW.user_id, NEW.sick_date);
    PERFORM public.recalculate_user_streaks_and_badges(NEW.user_id);
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.reconcile_sparks_for_date(OLD.user_id, OLD.sick_date);
    PERFORM public.recalculate_user_streaks_and_badges(OLD.user_id);
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_sick_day_gamification ON public.sick_days;
CREATE TRIGGER trg_sick_day_gamification
  AFTER INSERT OR UPDATE OR DELETE ON public.sick_days
  FOR EACH ROW EXECUTE FUNCTION public.handle_sick_day_change();

-- ----------------------------------------------------------------------------
-- 5. Monthly Consistency King Evaluation
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.evaluate_consistency_king(p_month_start date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_month_end date := (date_trunc('month', p_month_start::timestamp) + interval '1 month - 1 day')::date;
  v_max_days integer := 0;
  v_winner record;
  v_is_active boolean;
BEGIN
  SELECT is_active INTO v_is_active FROM public.achievements WHERE id = 'CONSISTENCY_KING';
  IF NOT COALESCE(v_is_active, false) THEN
    RETURN;
  END IF;

  IF v_month_end >= public.app_today_ist() THEN
    -- Month has not finished yet
    RETURN;
  END IF;

  WITH daily AS (
    SELECT
      p.id AS user_id,
      sr.study_date,
      round(SUM(sr.duration_minutes)::numeric / 60.0, 2) AS hours,
      public.get_target_for_date(p.id, sr.study_date) AS target
    FROM public.profiles p
    JOIN public.study_reports sr ON sr.user_id = p.id
    WHERE p.status = 'approved'
      AND p.is_active = true
      AND sr.study_date BETWEEN p_month_start AND v_month_end
      AND NOT EXISTS (
        SELECT 1 FROM public.sick_days sd
        WHERE sd.user_id = p.id AND sd.sick_date = sr.study_date AND sd.status = 'approved'
      )
    GROUP BY p.id, sr.study_date
  ),
  qual_counts AS (
    SELECT user_id, COUNT(*)::integer AS qual_days
    FROM daily
    WHERE hours >= round(target * 0.5, 2)
    GROUP BY user_id
  )
  SELECT MAX(qual_days) INTO v_max_days FROM qual_counts;

  IF COALESCE(v_max_days, 0) = 0 THEN
    RETURN;
  END IF;

  FOR v_winner IN
    WITH daily AS (
      SELECT
        p.id AS user_id,
        sr.study_date,
        round(SUM(sr.duration_minutes)::numeric / 60.0, 2) AS hours,
        public.get_target_for_date(p.id, sr.study_date) AS target
      FROM public.profiles p
      JOIN public.study_reports sr ON sr.user_id = p.id
      WHERE p.status = 'approved'
        AND p.is_active = true
        AND sr.study_date BETWEEN p_month_start AND v_month_end
        AND NOT EXISTS (
          SELECT 1 FROM public.sick_days sd
          WHERE sd.user_id = p.id AND sd.sick_date = sr.study_date AND sd.status = 'approved'
        )
      GROUP BY p.id, sr.study_date
    ),
    qual_counts AS (
      SELECT user_id, COUNT(*)::integer AS qual_days
      FROM daily
      WHERE hours >= round(target * 0.5, 2)
      GROUP BY user_id
    )
    SELECT user_id, qual_days FROM qual_counts WHERE qual_days = v_max_days
  LOOP
    INSERT INTO public.user_achievements (user_id, achievement_id, earned_date, metadata)
    VALUES (
      v_winner.user_id,
      'CONSISTENCY_KING',
      v_month_end,
      jsonb_build_object('month', to_char(p_month_start, 'YYYY-MM'), 'qualifying_days', v_winner.qual_days)
    )
    ON CONFLICT (user_id, achievement_id) DO NOTHING;
  END LOOP;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Daily Missed-Report Accountability Processor (Server-Side / Cron)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.process_missed_reports(p_target_date date DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_today date := public.app_today_ist();
  v_eval_date date := COALESCE(p_target_date, v_today - 1);
  v_settings public.app_settings;
  v_student record;
  v_minutes integer;
  v_target numeric;
  v_is_sick boolean;
  v_qualifies boolean;
  v_tx_id uuid;
  v_processed integer := 0;
  v_penalized integer := 0;
  v_sick_count integer := 0;
BEGIN
  IF v_eval_date >= v_today THEN
    RAISE EXCEPTION 'Cannot evaluate missed reports for today or future dates (%).', v_eval_date;
  END IF;

  SELECT * INTO v_settings FROM public.app_settings WHERE id = 1;

  FOR v_student IN
    SELECT p.*
    FROM public.profiles p
    WHERE p.status = 'approved'
      AND p.is_active = true
      AND (COALESCE(p.approved_at, p.created_at) AT TIME ZONE 'Asia/Kolkata')::date <= v_eval_date
  LOOP
    -- Skip if already evaluated
    IF EXISTS (
      SELECT 1 FROM public.daily_evaluations de
      WHERE de.user_id = v_student.id AND de.eval_date = v_eval_date
    ) THEN
      CONTINUE;
    END IF;

    SELECT EXISTS (
      SELECT 1 FROM public.sick_days sd
      WHERE sd.user_id = v_student.id AND sd.sick_date = v_eval_date AND sd.status = 'approved'
    ) INTO v_is_sick;

    SELECT COALESCE(SUM(duration_minutes), 0)::integer
    INTO v_minutes
    FROM public.study_reports sr
    WHERE sr.user_id = v_student.id AND sr.study_date = v_eval_date;

    v_target := public.get_target_for_date(v_student.id, v_eval_date);
    v_qualifies := (NOT v_is_sick) AND (round(v_minutes::numeric / 60.0, 2) >= round(v_target * 0.5, 2));
    v_tx_id := NULL;

    IF v_is_sick THEN
      v_sick_count := v_sick_count + 1;
      INSERT INTO public.daily_evaluations (
        user_id, eval_date, outcome, total_minutes, target_hours, qualified_streak
      ) VALUES (
        v_student.id, v_eval_date, 'sick_day', v_minutes, v_target, false
      );
    ELSIF v_minutes > 0 THEN
      INSERT INTO public.daily_evaluations (
        user_id, eval_date, outcome, total_minutes, target_hours, qualified_streak
      ) VALUES (
        v_student.id, v_eval_date, 'reported', v_minutes, v_target, v_qualifies
      );
    ELSE
      IF v_settings.sparks_missed_penalty > 0 THEN
        INSERT INTO public.sparks_transactions (
          user_id, amount, transaction_type, reference_date, reference_id, description
        ) VALUES (
          v_student.id,
          -v_settings.sparks_missed_penalty,
          'missed_penalty',
          v_eval_date,
          format('missed:%s', v_eval_date),
          format('Missed daily study report penalty for %s', v_eval_date)
        )
        ON CONFLICT DO NOTHING
        RETURNING id INTO v_tx_id;
      END IF;

      v_penalized := v_penalized + 1;
      INSERT INTO public.daily_evaluations (
        user_id, eval_date, outcome, total_minutes, target_hours, qualified_streak, penalty_transaction_id
      ) VALUES (
        v_student.id, v_eval_date, 'missed_penalized', 0, v_target, false, v_tx_id
      );
    END IF;

    PERFORM public.recalculate_user_streaks_and_badges(v_student.id);
    v_processed := v_processed + 1;
  END LOOP;

  -- If v_eval_date is the last day of its month, evaluate Consistency King for that month
  IF (v_eval_date + 1) = (date_trunc('month', v_eval_date::timestamp) + interval '1 month')::date THEN
    PERFORM public.evaluate_consistency_king(date_trunc('month', v_eval_date::timestamp)::date);
  END IF;

  RETURN jsonb_build_object(
    'eval_date', v_eval_date,
    'processed', v_processed,
    'penalized', v_penalized,
    'sick_days', v_sick_count
  );
END;
$$;

REVOKE ALL ON FUNCTION public.process_missed_reports(date) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7. Leaderboard RPC (Daily, Weekly, Monthly, Yearly, Custom + Category)
-- ----------------------------------------------------------------------------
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
    -- PostgreSQL date_trunc('week', ...) starts on Monday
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
        WHEN p_mode IN ('daily', 'yesterday') THEN COALESCE((
          SELECT array_agg(trim(sr.notes) ORDER BY sr.created_at ASC)
          FROM public.study_reports sr
          WHERE sr.user_id = p.id
            AND sr.study_date = v_start
            AND sr.notes IS NOT NULL
            AND trim(sr.notes) <> ''
        ), ARRAY[]::text[])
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

-- ----------------------------------------------------------------------------
-- 8. Public Profile RPC (Detailed view without sensitive PII)
-- ----------------------------------------------------------------------------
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

  SELECT jsonb_build_object(
    'id', p.id,
    'full_name', p.full_name,
    'prep_category', p.prep_category,
    'daily_target_hours', p.daily_target_hours,
    'target_exam', p.target_exam,
    'avatar_url', p.avatar_url,
    'avatar_color', p.avatar_color,
    'role', p.role,
    'sparks_balance', p.sparks_balance,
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

  v_today_target := public.get_target_for_date(p_user_id, v_today);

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
