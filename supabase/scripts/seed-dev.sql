-- ============================================================================
-- Study League: DEVELOPMENT-ONLY SEED SCRIPT
-- DO NOT RUN IN PRODUCTION!
-- ============================================================================
-- This script populates sample study reports and sick days for existing
-- approved development accounts so you can preview leaderboards, streaks,
-- SPARKS transactions, and achievement badges during local/staging testing.
--
-- Prerequisite: Create 2-4 test users via Auth Signup and approve them first.
-- ============================================================================

DO $$
DECLARE
  v_today date := public.app_today_ist();
  v_user record;
  v_day_offset integer;
  v_d date;
BEGIN
  FOR v_user IN
    SELECT id, full_name, daily_target_hours
    FROM public.profiles
    WHERE status = 'approved' AND is_active = true
    ORDER BY created_at ASC
    LIMIT 6
  LOOP
    FOR v_day_offset IN 1..7 LOOP
      v_d := v_today - v_day_offset;
      IF NOT EXISTS (
        SELECT 1 FROM public.study_reports
        WHERE user_id = v_user.id AND study_date = v_d
      ) THEN
        INSERT INTO public.study_reports (
          user_id, study_date, duration_minutes, subject, description, notes, session_time
        ) VALUES (
          v_user.id,
          v_d,
          GREATEST(120, ((v_user.daily_target_hours * 60)::integer - (v_day_offset * 15))),
          'Core Revision & Practice',
          'Completed timed practice sets and reviewed mistakes from mock test.',
          'Dev seed entry',
          '06:30:00'::time
        );
      END IF;
    END LOOP;
  END LOOP;
END;
$$;
