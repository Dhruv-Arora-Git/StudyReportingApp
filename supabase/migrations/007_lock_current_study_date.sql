-- ============================================================================
-- Study League: 007_lock_current_study_date.sql
-- Enforce Current Active Study Date (Asia/Kolkata, 3:00 AM IST reset) on
-- study_reports and sick_days for non-admin users.
-- Shop & Perks (perk_usages) remain unaffected.
-- ============================================================================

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

  IF TG_OP = 'INSERT' OR NEW.study_date IS DISTINCT FROM OLD.study_date THEN
    IF NEW.study_date <> v_today THEN
      RAISE EXCEPTION 'Backdated and future study logs are not allowed. You can only log sessions for the current study day.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_current_study_date ON public.study_reports;
CREATE TRIGGER trg_enforce_current_study_date
  BEFORE INSERT OR UPDATE ON public.study_reports
  FOR EACH ROW EXECUTE FUNCTION public.enforce_current_study_date();

CREATE OR REPLACE FUNCTION public.enforce_current_sick_date()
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

  IF TG_OP = 'INSERT' OR NEW.sick_date IS DISTINCT FROM OLD.sick_date THEN
    IF NEW.sick_date <> v_today THEN
      RAISE EXCEPTION 'Backdated and future sick days are not allowed. You can only declare a sick day for the current study day.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_current_sick_date ON public.sick_days;
CREATE TRIGGER trg_enforce_current_sick_date
  BEFORE INSERT OR UPDATE ON public.sick_days
  FOR EACH ROW EXECUTE FUNCTION public.enforce_current_sick_date();
