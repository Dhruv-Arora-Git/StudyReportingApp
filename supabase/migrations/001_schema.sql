-- ============================================================================
-- Study League: 001_schema.sql
-- Core relational PostgreSQL schema with Asia/Kolkata timezone discipline
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- Timezone Helper Functions (Always Asia/Kolkata)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.app_now_ist()
RETURNS timestamp
LANGUAGE sql
STABLE
AS $$
  SELECT now() AT TIME ZONE 'Asia/Kolkata';
$$;

CREATE OR REPLACE FUNCTION public.app_today_ist()
RETURNS date
LANGUAGE sql
STABLE
AS $$
  -- Study day resets at 03:00 AM IST so late-night sessions (00:00–02:59 IST) count toward the same study day
  SELECT ((now() AT TIME ZONE 'Asia/Kolkata') - interval '3 hours')::date;
$$;

CREATE OR REPLACE FUNCTION public.to_ist_date(p_ts timestamptz)
RETURNS date
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT (p_ts AT TIME ZONE 'Asia/Kolkata')::date;
$$;

-- ----------------------------------------------------------------------------
-- Generic updated_at trigger function
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 1. Profiles
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 2),
  prep_category text NOT NULL CHECK (prep_category IN ('full_time', 'job_prep')),
  daily_target_hours numeric(4,2) NOT NULL CHECK (daily_target_hours > 0 AND daily_target_hours <= 24),
  target_exam text NOT NULL CHECK (char_length(trim(target_exam)) >= 1),
  avatar_url text,
  avatar_color text NOT NULL DEFAULT '#6366F1',
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'admin')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  rejection_reason text,
  is_active boolean NOT NULL DEFAULT true,
  sparks_balance integer NOT NULL DEFAULT 0,
  current_streak integer NOT NULL DEFAULT 0,
  longest_streak integer NOT NULL DEFAULT 0,
  total_study_hours numeric(10,2) NOT NULL DEFAULT 0,
  approved_at timestamptz,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_status_active ON public.profiles(status, is_active);
CREATE INDEX IF NOT EXISTS idx_profiles_prep_category ON public.profiles(prep_category);

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Target History (Preserves historical daily targets)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.target_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  daily_target_hours numeric(4,2) NOT NULL CHECK (daily_target_hours > 0 AND daily_target_hours <= 24),
  effective_from date NOT NULL DEFAULT public.app_today_ist(),
  changed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, effective_from)
);

CREATE INDEX IF NOT EXISTS idx_target_history_user_date
  ON public.target_history(user_id, effective_from DESC);

CREATE OR REPLACE FUNCTION public.get_target_for_date(p_user_id uuid, p_date date)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT th.daily_target_hours
      FROM public.target_history th
      WHERE th.user_id = p_user_id
        AND th.effective_from <= p_date
      ORDER BY th.effective_from DESC, th.created_at DESC
      LIMIT 1
    ),
    (
      SELECT th.daily_target_hours
      FROM public.target_history th
      WHERE th.user_id = p_user_id
      ORDER BY th.effective_from ASC, th.created_at ASC
      LIMIT 1
    ),
    (
      SELECT p.daily_target_hours
      FROM public.profiles p
      WHERE p.id = p_user_id
    ),
    6.0
  );
$$;

-- ----------------------------------------------------------------------------
-- 3. App Settings (Admin-configurable SPARKS rewards, penalties & rules)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_settings (
  id integer PRIMARY KEY CHECK (id = 1),
  sparks_per_hour integer NOT NULL DEFAULT 10 CHECK (sparks_per_hour >= 0),
  sparks_per_report integer NOT NULL DEFAULT 5 CHECK (sparks_per_report >= 0),
  sparks_daily_target_bonus integer NOT NULL DEFAULT 20 CHECK (sparks_daily_target_bonus >= 0),
  sparks_streak_7 integer NOT NULL DEFAULT 50 CHECK (sparks_streak_7 >= 0),
  sparks_streak_15 integer NOT NULL DEFAULT 100 CHECK (sparks_streak_15 >= 0),
  sparks_streak_30 integer NOT NULL DEFAULT 250 CHECK (sparks_streak_30 >= 0),
  sparks_streak_100 integer NOT NULL DEFAULT 500 CHECK (sparks_streak_100 >= 0),
  sparks_missed_penalty integer NOT NULL DEFAULT 20 CHECK (sparks_missed_penalty >= 0),
  report_edit_window_hours integer NOT NULL DEFAULT 48 CHECK (report_edit_window_hours >= 1 AND report_edit_window_hours <= 720),
  max_backdate_days integer NOT NULL DEFAULT 3 CHECK (max_backdate_days >= 0 AND max_backdate_days <= 30),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

DROP TRIGGER IF EXISTS trg_app_settings_updated_at ON public.app_settings;
CREATE TRIGGER trg_app_settings_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Study Reports
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.study_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  study_date date NOT NULL DEFAULT public.app_today_ist(),
  duration_minutes integer NOT NULL CHECK (duration_minutes > 0 AND duration_minutes <= 1440),
  duration_hours numeric(6,2) GENERATED ALWAYS AS (round((duration_minutes::numeric / 60.0), 2)) STORED,
  subject text NOT NULL CHECK (char_length(trim(subject)) >= 1 AND char_length(subject) <= 120),
  description text NOT NULL CHECK (char_length(trim(description)) >= 3 AND char_length(description) <= 3000),
  notes text CHECK (notes IS NULL OR char_length(notes) <= 1500),
  session_time time NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::time,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_study_reports_user_date
  ON public.study_reports(user_id, study_date DESC);
CREATE INDEX IF NOT EXISTS idx_study_reports_date
  ON public.study_reports(study_date DESC);

DROP TRIGGER IF EXISTS trg_study_reports_updated_at ON public.study_reports;
CREATE TRIGGER trg_study_reports_updated_at
  BEFORE UPDATE ON public.study_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. Sick Days
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sick_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  sick_date date NOT NULL,
  reason text CHECK (reason IS NULL OR char_length(reason) <= 500),
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('approved', 'overridden_rejected')),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, sick_date)
);

CREATE INDEX IF NOT EXISTS idx_sick_days_user_date
  ON public.sick_days(user_id, sick_date DESC);

DROP TRIGGER IF EXISTS trg_sick_days_updated_at ON public.sick_days;
CREATE TRIGGER trg_sick_days_updated_at
  BEFORE UPDATE ON public.sick_days
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. SPARKS Transactions Ledger
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.sparks_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  amount integer NOT NULL,
  transaction_type text NOT NULL CHECK (
    transaction_type IN (
      'study_hours',
      'daily_report',
      'daily_target_bonus',
      'streak_milestone',
      'missed_penalty',
      'recalculation_adjustment',
      'admin_reversal',
      'admin_adjustment'
    )
  ),
  reference_date date,
  reference_id text,
  description text NOT NULL,
  is_reversed boolean NOT NULL DEFAULT false,
  reversed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reversed_at timestamptz,
  reversal_reason text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_sparks_tx_user_created
  ON public.sparks_transactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sparks_tx_user_date_type
  ON public.sparks_transactions(user_id, reference_date, transaction_type);

-- Idempotency guard for non-reversed milestone/missed/reversal entries with a reference_id
CREATE UNIQUE INDEX IF NOT EXISTS idx_sparks_tx_idempotent_ref
  ON public.sparks_transactions(user_id, transaction_type, reference_id)
  WHERE reference_id IS NOT NULL AND is_reversed = false;

-- ----------------------------------------------------------------------------
-- 7. Achievements Catalog & User Achievements
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.achievements (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL,
  category text NOT NULL CHECK (category IN ('hours', 'streak', 'performance', 'special')),
  icon_key text NOT NULL,
  threshold numeric NOT NULL DEFAULT 1,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_achievements_updated_at ON public.achievements;
CREATE TRIGGER trg_achievements_updated_at
  BEFORE UPDATE ON public.achievements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.achievements (id, name, description, category, icon_key, threshold, sort_order) VALUES
  ('IGNITION', 'IGNITION', 'Accumulate 10 total study hours.', 'hours', 'flame', 10, 10),
  ('MOMENTUM', 'MOMENTUM', 'Accumulate 50 total study hours.', 'hours', 'zap', 50, 20),
  ('POWERHOUSE', 'POWERHOUSE', 'Accumulate 100 total study hours.', 'hours', 'battery-charging', 100, 30),
  ('UNSTOPPABLE', 'UNSTOPPABLE', 'Accumulate 250 total study hours.', 'hours', 'rocket', 250, 40),
  ('LEGEND', 'LEGEND', 'Accumulate 500 total study hours.', 'hours', 'crown', 500, 50),
  ('MYTHIC', 'MYTHIC', 'Accumulate 1,000 total study hours.', 'hours', 'sparkles', 1000, 60),

  ('ON_FIRE', 'ON FIRE', 'Maintain a 7-day consecutive qualifying streak.', 'streak', 'fire', 7, 70),
  ('CHARGED', 'CHARGED', 'Maintain a 15-day consecutive qualifying streak.', 'streak', 'bolt', 15, 80),
  ('UNBREAKABLE', 'UNBREAKABLE', 'Maintain a 30-day consecutive qualifying streak.', 'streak', 'shield', 30, 90),
  ('ETERNAL_FLAME', 'ETERNAL FLAME', 'Maintain a 100-day consecutive qualifying streak.', 'streak', 'sun', 100, 100),

  ('TARGET_CRUSHER', 'TARGET CRUSHER', 'Achieve 100% or more of your daily study target.', 'performance', 'target', 100, 110),
  ('OVERDRIVE', 'OVERDRIVE', 'Achieve 150% or more of your daily study target.', 'performance', 'gauge', 150, 120),
  ('SCHOLAR', 'SCHOLAR', 'Complete 7 qualifying study days (50%+ of daily target).', 'performance', 'book-open', 7, 130),
  ('PERFECT_WEEK', 'PERFECT WEEK', 'Achieve 100% of your daily target all 7 days of a Mon-Sun week.', 'performance', 'calendar-check', 7, 140),

  ('EARLY_BIRD', 'EARLY BIRD', 'Log a study session starting before 7:00 AM IST.', 'special', 'sunrise', 1, 150),
  ('NIGHT_OWL', 'NIGHT OWL', 'Log a study session at or after 10:00 PM IST.', 'special', 'moon', 1, 160),
  ('COMEBACK_KING', 'COMEBACK KING', 'Return after a missed reporting day and hit 100% of your daily target.', 'special', 'refresh-cw', 1, 170),
  ('CONSISTENCY_KING', 'CONSISTENCY KING', 'Record the most qualifying study days in a completed calendar month.', 'special', 'award', 1, 180)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.user_achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  achievement_id text NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
  earned_at timestamptz NOT NULL DEFAULT now(),
  earned_date date NOT NULL DEFAULT public.app_today_ist(),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (user_id, achievement_id)
);

CREATE INDEX IF NOT EXISTS idx_user_achievements_user
  ON public.user_achievements(user_id, earned_at ASC);

-- ----------------------------------------------------------------------------
-- 8. Daily Evaluations (Missed-report accountability tracking)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.daily_evaluations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  eval_date date NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('reported', 'sick_day', 'missed_penalized')),
  total_minutes integer NOT NULL DEFAULT 0,
  target_hours numeric(4,2) NOT NULL DEFAULT 0,
  qualified_streak boolean NOT NULL DEFAULT false,
  penalty_transaction_id uuid REFERENCES public.sparks_transactions(id) ON DELETE SET NULL,
  evaluated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, eval_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_evaluations_date
  ON public.daily_evaluations(eval_date DESC);

-- ----------------------------------------------------------------------------
-- 9. Admin Audit Logs
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  action text NOT NULL,
  target_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  entity_type text NOT NULL,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created
  ON public.admin_audit_logs(created_at DESC);

-- ----------------------------------------------------------------------------
-- 10. Public Profiles View (NEVER exposes email or private fields)
-- ----------------------------------------------------------------------------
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
WHERE p.status = 'approved' AND p.is_active = true;
