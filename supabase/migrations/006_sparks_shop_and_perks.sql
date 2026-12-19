-- ============================================================================
-- Study League: 006_sparks_shop_and_perks.sql
-- SPARKS Shop, Utility Perks, Avatar Frames & Flairs, Personal Rewards,
-- and Lifetime SPARKS vs Spendable Balance
-- ============================================================================

-- 1. Extend profiles with lifetime_sparks & equipped cosmetics
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS lifetime_sparks integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS equipped_frame text,
  ADD COLUMN IF NOT EXISTS equipped_flair text;

-- Update profile guard trigger so clients cannot spoof lifetime_sparks or cosmetics directly
CREATE OR REPLACE FUNCTION public.protect_profile_sensitive_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
       OR NEW.lifetime_sparks IS DISTINCT FROM OLD.lifetime_sparks
       OR NEW.equipped_frame IS DISTINCT FROM OLD.equipped_frame
       OR NEW.equipped_flair IS DISTINCT FROM OLD.equipped_flair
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

-- 2. Extend sparks_transactions transaction_type CHECK constraint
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
      'personal_reward'
    )
  );

-- 3. Update sync_user_sparks_balance to maintain both spendable & lifetime SPARKS
CREATE OR REPLACE FUNCTION public.sync_user_sparks_balance(p_user_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance integer;
  v_lifetime integer;
BEGIN
  SELECT
    COALESCE(SUM(amount), 0)::integer,
    COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0)::integer
  INTO v_balance, v_lifetime
  FROM public.sparks_transactions
  WHERE user_id = p_user_id;

  PERFORM set_config('app.bypass_profile_guard', 'true', true);

  UPDATE public.profiles
  SET sparks_balance = v_balance,
      lifetime_sparks = v_lifetime
  WHERE id = p_user_id;

  RETURN v_balance;
END;
$$;

-- Backfill lifetime_sparks for existing profiles
DO $$
DECLARE
  v_row record;
BEGIN
  FOR v_row IN SELECT id FROM public.profiles LOOP
    PERFORM public.sync_user_sparks_balance(v_row.id);
  END LOOP;
END;
$$;

-- 4. Shop Items (Admin-configurable catalog)
CREATE TABLE IF NOT EXISTS public.shop_items (
  id text PRIMARY KEY,
  name text NOT NULL,
  description text NOT NULL,
  category text NOT NULL CHECK (category IN ('perk', 'frame', 'flair')),
  cost integer NOT NULL CHECK (cost >= 1 AND cost <= 100000),
  monthly_limit integer CHECK (monthly_limit IS NULL OR monthly_limit >= 1),
  is_active boolean NOT NULL DEFAULT true,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.shop_items (id, name, description, category, cost, monthly_limit, metadata, sort_order)
VALUES
  (
    'streak_freeze',
    'Streak Freeze',
    'Protect your streak on a planned off-day without declaring a Sick Day.',
    'perk',
    250,
    2,
    '{"icon": "snowflake"}'::jsonb,
    10
  ),
  (
    'target_flex',
    'Daily Target Flex Pass',
    'Halves your daily study target for one busy day while keeping your completion bar green.',
    'perk',
    150,
    2,
    '{"icon": "sliders"}'::jsonb,
    20
  ),
  (
    'penalty_waiver',
    'Missed-Report Waiver',
    'Reverses one recent -20 SPARKS missed-report penalty.',
    'perk',
    100,
    2,
    '{"icon": "shield"}'::jsonb,
    30
  ),
  (
    'frame_electric',
    'Electric Blue Ring',
    'Glowing electric blue ring around your avatar on the Leaderboard and top bar.',
    'frame',
    150,
    NULL,
    '{"ringClass": "ring-2 ring-blue-400 shadow-[0_0_12px_rgba(96,165,250,0.55)]"}'::jsonb,
    40
  ),
  (
    'frame_mint',
    'Emerald Mint Aura',
    'Vibrant mint aura around your avatar.',
    'frame',
    250,
    NULL,
    '{"ringClass": "ring-2 ring-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.55)]"}'::jsonb,
    50
  ),
  (
    'frame_amber',
    'Solar Gold Halo',
    'Warm amber-gold halo around your avatar.',
    'frame',
    350,
    NULL,
    '{"ringClass": "ring-2 ring-amber-400 shadow-[0_0_14px_rgba(251,191,36,0.55)]"}'::jsonb,
    60
  ),
  (
    'frame_violet',
    'Violet Neon Frame',
    'Deep violet neon frame around your avatar.',
    'frame',
    500,
    NULL,
    '{"ringClass": "ring-2 ring-violet-400 shadow-[0_0_14px_rgba(167,139,250,0.6)]"}'::jsonb,
    70
  ),
  (
    'flair_custom',
    'Leaderboard Status Flair',
    'Unlock a custom short tag next to your name (e.g. Mock Slayer, Night Owl, Relentless).',
    'flair',
    300,
    NULL,
    '{"presets": ["Mock Slayer", "Night Owl", "Relentless", "Early Bird", "Deep Work"]}'::jsonb,
    80
  )
ON CONFLICT (id) DO NOTHING;

-- 5. User Inventory & Perk Usages
CREATE TABLE IF NOT EXISTS public.user_inventory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id text NOT NULL REFERENCES public.shop_items(id) ON DELETE CASCADE,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 0),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  acquired_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, item_id)
);

CREATE TABLE IF NOT EXISTS public.perk_usages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_id text NOT NULL REFERENCES public.shop_items(id) ON DELETE CASCADE,
  target_date date NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, item_id, target_date)
);

-- 6. Personal Rewards (Self-Redemption Treats)
CREATE TABLE IF NOT EXISTS public.personal_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 80),
  cost integer NOT NULL CHECK (cost >= 10 AND cost <= 50000),
  times_redeemed integer NOT NULL DEFAULT 0,
  last_redeemed_at timestamptz,
  is_archived boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- RLS Policies
ALTER TABLE public.shop_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.perk_usages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.personal_rewards ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "shop_items_select" ON public.shop_items;
CREATE POLICY "shop_items_select" ON public.shop_items
  FOR SELECT TO authenticated
  USING (public.is_approved_active_user() OR public.is_admin());

DROP POLICY IF EXISTS "shop_items_admin_all" ON public.shop_items;
CREATE POLICY "shop_items_admin_all" ON public.shop_items
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "user_inventory_select" ON public.user_inventory;
CREATE POLICY "user_inventory_select" ON public.user_inventory
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "perk_usages_select" ON public.perk_usages;
CREATE POLICY "perk_usages_select" ON public.perk_usages
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "personal_rewards_select" ON public.personal_rewards;
CREATE POLICY "personal_rewards_select" ON public.personal_rewards
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "personal_rewards_insert" ON public.personal_rewards;
CREATE POLICY "personal_rewards_insert" ON public.personal_rewards
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND (public.is_approved_active_user() OR public.is_admin()));

DROP POLICY IF EXISTS "personal_rewards_update" ON public.personal_rewards;
CREATE POLICY "personal_rewards_update" ON public.personal_rewards
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "personal_rewards_delete" ON public.personal_rewards;
CREATE POLICY "personal_rewards_delete" ON public.personal_rewards
  FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- 7. Update get_target_for_date to honor Daily Target Flex Pass
CREATE OR REPLACE FUNCTION public.get_target_for_date(p_user_id uuid, p_date date)
RETURNS numeric
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN EXISTS (
      SELECT 1 FROM public.perk_usages pu
      WHERE pu.user_id = p_user_id
        AND pu.item_id = 'target_flex'
        AND pu.target_date = p_date
    )
    THEN round(
      COALESCE(
        (
          SELECT th.daily_target_hours
          FROM public.target_history th
          WHERE th.user_id = p_user_id AND th.effective_from <= p_date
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
        (SELECT p.daily_target_hours FROM public.profiles p WHERE p.id = p_user_id),
        6.0
      ) * 0.5,
      2
    )
    ELSE COALESCE(
      (
        SELECT th.daily_target_hours
        FROM public.target_history th
        WHERE th.user_id = p_user_id AND th.effective_from <= p_date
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
      (SELECT p.daily_target_hours FROM public.profiles p WHERE p.id = p_user_id),
      6.0
    )
  END;
$$;

-- 8. Atomic Shop Purchase RPC
CREATE OR REPLACE FUNCTION public.purchase_shop_item(p_item_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_profile public.profiles;
  v_item public.shop_items;
  v_existing public.user_inventory;
  v_month_start date := date_trunc('month', public.app_today_ist()::timestamp)::date;
  v_month_count integer := 0;
  v_new_balance integer;
BEGIN
  IF v_user_id IS NULL OR NOT (public.is_approved_active_user() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Access denied: approved active account required.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id FOR UPDATE;
  SELECT * INTO v_item FROM public.shop_items WHERE id = p_item_id;

  IF NOT FOUND OR NOT v_item.is_active THEN
    RAISE EXCEPTION 'This shop item is not available.';
  END IF;

  IF v_profile.sparks_balance < v_item.cost THEN
    RAISE EXCEPTION 'Insufficient SPARKS balance (% needed, % available).', v_item.cost, v_profile.sparks_balance;
  END IF;

  SELECT * INTO v_existing
  FROM public.user_inventory
  WHERE user_id = v_user_id AND item_id = p_item_id
  FOR UPDATE;

  IF v_item.category IN ('frame', 'flair') AND v_existing.id IS NOT NULL AND v_existing.quantity > 0 THEN
    RAISE EXCEPTION 'You already unlocked this cosmetic.';
  END IF;

  IF v_item.monthly_limit IS NOT NULL THEN
    SELECT COUNT(*)
    INTO v_month_count
    FROM public.sparks_transactions
    WHERE user_id = v_user_id
      AND transaction_type = 'shop_purchase'
      AND reference_id = p_item_id
      AND created_at >= v_month_start::timestamp;

    IF v_month_count >= v_item.monthly_limit THEN
      RAISE EXCEPTION 'Monthly purchase limit (% per month) reached for %.', v_item.monthly_limit, v_item.name;
    END IF;
  END IF;

  INSERT INTO public.sparks_transactions (
    user_id,
    amount,
    transaction_type,
    reference_date,
    reference_id,
    description,
    created_by
  )
  VALUES (
    v_user_id,
    -v_item.cost,
    'shop_purchase',
    public.app_today_ist(),
    v_item.id,
    format('Redeemed %s', v_item.name),
    v_user_id
  );

  IF v_existing.id IS NULL THEN
    INSERT INTO public.user_inventory (user_id, item_id, quantity)
    VALUES (v_user_id, v_item.id, 1);
  ELSE
    UPDATE public.user_inventory
    SET quantity = quantity + 1,
        updated_at = now()
    WHERE id = v_existing.id;
  END IF;

  v_new_balance := public.sync_user_sparks_balance(v_user_id);

  RETURN jsonb_build_object(
    'item_id', v_item.id,
    'new_balance', v_new_balance
  );
END;
$$;

-- 9. Equip Avatar Frame or Status Flair RPC
CREATE OR REPLACE FUNCTION public.equip_cosmetic(
  p_kind text,
  p_value text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_owned boolean := false;
  v_clean text;
BEGIN
  IF v_user_id IS NULL OR NOT (public.is_approved_active_user() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Access denied.';
  END IF;

  IF p_kind = 'frame' THEN
    IF p_value IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.user_inventory ui
        JOIN public.shop_items si ON si.id = ui.item_id
        WHERE ui.user_id = v_user_id
          AND ui.item_id = p_value
          AND ui.quantity > 0
          AND si.category = 'frame'
      ) INTO v_owned;
      IF NOT v_owned THEN
        RAISE EXCEPTION 'Unlock this avatar frame in the Shop first.';
      END IF;
    END IF;

    PERFORM set_config('app.bypass_profile_guard', 'true', true);
    UPDATE public.profiles SET equipped_frame = p_value WHERE id = v_user_id;

  ELSIF p_kind = 'flair' THEN
    IF p_value IS NOT NULL THEN
      SELECT EXISTS (
        SELECT 1 FROM public.user_inventory
        WHERE user_id = v_user_id AND item_id = 'flair_custom' AND quantity > 0
      ) INTO v_owned;
      IF NOT v_owned THEN
        RAISE EXCEPTION 'Unlock Leaderboard Status Flair in the Shop first.';
      END IF;
      v_clean := left(trim(p_value), 24);
      IF char_length(v_clean) < 2 THEN
        RAISE EXCEPTION 'Flair must be at least 2 characters.';
      END IF;
    ELSE
      v_clean := NULL;
    END IF;

    PERFORM set_config('app.bypass_profile_guard', 'true', true);
    UPDATE public.profiles SET equipped_flair = v_clean WHERE id = v_user_id;
  ELSE
    RAISE EXCEPTION 'Invalid cosmetic kind: %', p_kind;
  END IF;
END;
$$;

-- 10. Use Utility Perks RPC (streak_freeze, target_flex, penalty_waiver)
CREATE OR REPLACE FUNCTION public.use_perk(
  p_item_id text,
  p_target_date date
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_today date := public.app_today_ist();
  v_inv public.user_inventory;
  v_penalty_tx public.sparks_transactions;
  v_new_balance integer;
BEGIN
  IF v_user_id IS NULL OR NOT (public.is_approved_active_user() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Access denied.';
  END IF;

  IF p_target_date > v_today + 7 OR p_target_date < v_today - 14 THEN
    RAISE EXCEPTION 'Selected date is outside the allowed perk window.';
  END IF;

  SELECT * INTO v_inv
  FROM public.user_inventory
  WHERE user_id = v_user_id AND item_id = p_item_id
  FOR UPDATE;

  IF NOT FOUND OR v_inv.quantity <= 0 THEN
    RAISE EXCEPTION 'You do not have any % in your inventory.', p_item_id;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.perk_usages
    WHERE user_id = v_user_id AND item_id = p_item_id AND target_date = p_target_date
  ) THEN
    RAISE EXCEPTION 'This perk is already active for %.', p_target_date;
  END IF;

  IF p_item_id = 'penalty_waiver' THEN
    SELECT * INTO v_penalty_tx
    FROM public.sparks_transactions
    WHERE user_id = v_user_id
      AND transaction_type = 'missed_penalty'
      AND reference_date = p_target_date
      AND is_reversed = false
    ORDER BY created_at DESC
    LIMIT 1
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'No active missed-report penalty found for %.', p_target_date;
    END IF;

    UPDATE public.sparks_transactions
    SET is_reversed = true,
        reversed_by = v_user_id,
        reversed_at = now(),
        reversal_reason = 'Waived with Missed-Report Waiver perk'
    WHERE id = v_penalty_tx.id;

    INSERT INTO public.sparks_transactions (
      user_id,
      amount,
      transaction_type,
      reference_date,
      reference_id,
      description,
      created_by
    )
    VALUES (
      v_user_id,
      ABS(v_penalty_tx.amount),
      'admin_reversal',
      p_target_date,
      v_penalty_tx.id::text,
      format('Penalty waived for %s', p_target_date),
      v_user_id
    );
  END IF;

  INSERT INTO public.perk_usages (user_id, item_id, target_date)
  VALUES (v_user_id, p_item_id, p_target_date);

  UPDATE public.user_inventory
  SET quantity = quantity - 1,
      updated_at = now()
  WHERE id = v_inv.id;

  IF p_item_id = 'target_flex' THEN
    PERFORM public.reconcile_sparks_for_date(v_user_id, p_target_date);
    PERFORM public.recalculate_user_streaks_and_badges(v_user_id);
  END IF;

  v_new_balance := public.sync_user_sparks_balance(v_user_id);

  RETURN jsonb_build_object(
    'item_id', p_item_id,
    'target_date', p_target_date,
    'new_balance', v_new_balance
  );
END;
$$;

-- 11. Redeem Personal Reward RPC
CREATE OR REPLACE FUNCTION public.redeem_personal_reward(p_reward_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_profile public.profiles;
  v_reward public.personal_rewards;
  v_new_balance integer;
BEGIN
  IF v_user_id IS NULL OR NOT (public.is_approved_active_user() OR public.is_admin()) THEN
    RAISE EXCEPTION 'Access denied.';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id FOR UPDATE;
  SELECT * INTO v_reward
  FROM public.personal_rewards
  WHERE id = p_reward_id AND user_id = v_user_id AND is_archived = false
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Personal reward not found.';
  END IF;

  IF v_profile.sparks_balance < v_reward.cost THEN
    RAISE EXCEPTION 'Insufficient SPARKS balance (% needed, % available).', v_reward.cost, v_profile.sparks_balance;
  END IF;

  INSERT INTO public.sparks_transactions (
    user_id,
    amount,
    transaction_type,
    reference_date,
    reference_id,
    description,
    created_by
  )
  VALUES (
    v_user_id,
    -v_reward.cost,
    'personal_reward',
    public.app_today_ist(),
    v_reward.id::text,
    format('Reward claimed: %s', v_reward.title),
    v_user_id
  );

  UPDATE public.personal_rewards
  SET times_redeemed = times_redeemed + 1,
      last_redeemed_at = now()
  WHERE id = v_reward.id;

  v_new_balance := public.sync_user_sparks_balance(v_user_id);

  RETURN jsonb_build_object(
    'reward_id', v_reward.id,
    'title', v_reward.title,
    'cost', v_reward.cost,
    'new_balance', v_new_balance
  );
END;
$$;

-- 12. Admin Update Shop Item RPC
CREATE OR REPLACE FUNCTION public.admin_update_shop_item(
  p_item_id text,
  p_cost integer,
  p_monthly_limit integer,
  p_is_active boolean
)
RETURNS public.shop_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item public.shop_items;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required.';
  END IF;

  UPDATE public.shop_items
  SET cost = p_cost,
      monthly_limit = p_monthly_limit,
      is_active = p_is_active,
      updated_at = now()
  WHERE id = p_item_id
  RETURNING * INTO v_item;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Shop item not found: %', p_item_id;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_user_id, details)
  VALUES (
    auth.uid(),
    'update_shop_item',
    NULL,
    jsonb_build_object('item_id', p_item_id, 'cost', p_cost, 'monthly_limit', p_monthly_limit, 'is_active', p_is_active)
  );

  RETURN v_item;
END;
$$;

-- 13. Update get_leaderboard to include equipped_frame, equipped_flair, and lifetime_sparks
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
  equipped_frame text,
  equipped_flair text,
  prep_category text,
  target_exam text,
  period_hours numeric,
  daily_target_hours numeric,
  completion_pct numeric,
  current_streak integer,
  longest_streak integer,
  total_study_hours numeric,
  sparks_balance integer,
  lifetime_sparks integer,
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
      p.equipped_frame,
      p.equipped_flair,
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
      p.lifetime_sparks,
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
    sh.equipped_frame,
    sh.equipped_flair,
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
    sh.lifetime_sparks,
    sh.sick_today AS is_sick_today,
    sh.user_badges AS badges,
    sh.day_ach AS day_achievements
  FROM student_hours sh
  ORDER BY sh.p_hours DESC, sh.current_streak DESC, sh.total_study_hours DESC, lower(sh.full_name) ASC, sh.id ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.purchase_shop_item(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.purchase_shop_item(text) TO authenticated;

REVOKE ALL ON FUNCTION public.equip_cosmetic(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.equip_cosmetic(text, text) TO authenticated;

REVOKE ALL ON FUNCTION public.use_perk(text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.use_perk(text, date) TO authenticated;

REVOKE ALL ON FUNCTION public.redeem_personal_reward(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_personal_reward(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.admin_update_shop_item(text, integer, integer, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_shop_item(text, integer, integer, boolean) TO authenticated;

REVOKE ALL ON FUNCTION public.get_leaderboard(text, text, date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_leaderboard(text, text, date, date) TO authenticated;
