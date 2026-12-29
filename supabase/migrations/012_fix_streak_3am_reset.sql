-- ============================================================================
-- Study League: 012_fix_streak_3am_reset.sql
-- Ensure app_today_ist(), streak recalculation, and missed-report evaluation
-- all use the 3:00 AM IST daily cutoff (never midnight 00:00 IST), and
-- recalculate all active students' streaks immediately.
-- ============================================================================

-- 1. Guarantee app_today_ist() resets at 03:00 AM IST
CREATE OR REPLACE FUNCTION public.app_today_ist()
RETURNS date
LANGUAGE sql
STABLE
AS $$
  -- Study day resets at 03:00 AM IST so late-night sessions (00:00–02:59 IST) count toward the same study day
  SELECT ((now() AT TIME ZONE 'Asia/Kolkata') - interval '3 hours')::date;
$$;

-- 2. Align join_date in recalculate_user_streaks_and_badges with 3:00 AM IST cutoff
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

  v_join_date := ((COALESCE(v_profile.approved_at, v_profile.created_at) AT TIME ZONE 'Asia/Kolkata') - interval '3 hours')::date;

  SELECT min(study_date), COALESCE(round(SUM(duration_minutes)::numeric / 60.0, 2), 0)
  INTO v_earliest_report, v_total_hours
  FROM public.study_reports
  WHERE user_id = p_user_id;

  v_start_date := LEAST(v_join_date, COALESCE(v_earliest_report, v_join_date));
  IF v_start_date > v_today THEN
    v_start_date := v_today;
  END IF;

  -- Walk day-by-day from start date to active study day (3:00 AM IST cutoff)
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
    excused AS (
      SELECT sick_date AS excused_date
      FROM public.sick_days
      WHERE user_id = p_user_id AND status = 'approved'
      UNION
      SELECT target_date AS excused_date
      FROM public.perk_usages
      WHERE user_id = p_user_id AND item_id IN ('streak_freeze', 'penalty_waiver')
    )
    SELECT
      days.d,
      COALESCE(rep.mins, 0) AS mins,
      (excused.excused_date IS NOT NULL) AS is_sick,
      public.get_target_for_date(p_user_id, days.d) AS target
    FROM days
    LEFT JOIN rep ON rep.study_date = days.d
    LEFT JOIN excused ON excused.excused_date = days.d
    ORDER BY days.d ASC
  LOOP
    v_hours_dec := round((rec.mins::numeric / 60.0), 2);
    v_qualifies := (v_hours_dec >= round(rec.target * 0.5, 2));
    v_full_target := (v_hours_dec >= rec.target);

    IF v_qualifies THEN
      IF v_running_streak = 0 THEN
        v_run_start := rec.d;
      END IF;
      v_running_streak := v_running_streak + 1;
      v_qualifying_days := v_qualifying_days + 1;
      IF v_running_streak > v_longest_streak THEN
        v_longest_streak := v_running_streak;
      END IF;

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

      IF (v_hours_dec >= round(rec.target * 1.5, 2)) AND NOT v_hit_150 THEN
        v_hit_150 := true;
        v_hit_150_date := rec.d;
      END IF;

      v_prev_missed := false;
    ELSIF rec.is_sick THEN
      v_prev_missed := false;
    ELSE
      IF rec.d < v_today THEN
        v_running_streak := 0;
        v_run_start := NULL;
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

  SELECT min(study_date) INTO v_early_bird_date
  FROM public.study_reports
  WHERE user_id = p_user_id AND session_time < '07:00:00'::time;

  SELECT min(study_date) INTO v_night_owl_date
  FROM public.study_reports
  WHERE user_id = p_user_id AND session_time >= '22:00:00'::time;

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.profiles
  SET total_study_hours = v_total_hours,
      current_streak = v_running_streak,
      longest_streak = v_longest_streak
  WHERE id = p_user_id;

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

  DELETE FROM public.user_achievements
  WHERE user_id = p_user_id
    AND achievement_id <> 'CONSISTENCY_KING'
    AND NOT (achievement_id = ANY(v_earned_ids));

  PERFORM public.sync_user_sparks_balance(p_user_id);
END;
$$;

-- 3. Align process_missed_reports join-date check with 3:00 AM IST cutoff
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
      AND ((COALESCE(p.approved_at, p.created_at) AT TIME ZONE 'Asia/Kolkata') - interval '3 hours')::date <= v_eval_date
  LOOP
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

-- 4. Immediately recalculate streaks and badges for all active approved students
DO $$
DECLARE
  v_uid uuid;
BEGIN
  FOR v_uid IN
    SELECT id FROM public.profiles WHERE status = 'approved' AND is_active = true
  LOOP
    PERFORM public.recalculate_user_streaks_and_badges(v_uid);
  END LOOP;
END;
$$;
