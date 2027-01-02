-- ============================================================================
-- Study League: 014_avatar_studio_and_pricing.sql
-- 1. Increase Avatar Frame prices to match their upgraded animated tiers.
-- 2. Add 'avatar' category to shop_items with:
--    - avatar_icon_pack (450 SPARKS): pick any icon & background color
--    - avatar_signature (1200 SPARKS): signature initials monogram + 4 fonts + bg color
-- 3. Extend purchase_shop_item and equip_cosmetic for 'avatar'.
-- ============================================================================

-- 1. Allow 'avatar' in shop_items.category
ALTER TABLE public.shop_items
  DROP CONSTRAINT IF EXISTS shop_items_category_check;

ALTER TABLE public.shop_items
  ADD CONSTRAINT shop_items_category_check
  CHECK (category IN ('perk', 'frame', 'flair', 'avatar'));

-- 2. Increase Avatar Frame prices
UPDATE public.shop_items SET cost = 250, updated_at = now() WHERE id = 'frame_electric';
UPDATE public.shop_items SET cost = 400, updated_at = now() WHERE id = 'frame_mint';
UPDATE public.shop_items SET cost = 600, updated_at = now() WHERE id = 'frame_amber';
UPDATE public.shop_items SET cost = 900, updated_at = now() WHERE id = 'frame_violet';

-- 3. Seed Avatar Studio items (Signature Initials is the most costly item at 1,200 SPARKS)
INSERT INTO public.shop_items (id, name, description, category, cost, monthly_limit, sort_order)
VALUES
  (
    'avatar_icon_pack',
    'Custom Icon & Color',
    'Choose any avatar icon (Rocket, Atom, Blaze, etc.) and customize its background color.',
    'avatar',
    450,
    NULL,
    25
  ),
  (
    'avatar_signature',
    'Signature Initials Avatar',
    'Turn your initials into a luxury monogram with 4 signature fonts and custom background colors.',
    'avatar',
    1200,
    NULL,
    26
  )
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  category = EXCLUDED.category,
  cost = EXCLUDED.cost,
  sort_order = EXCLUDED.sort_order,
  updated_at = now();

-- 4. Update purchase_shop_item so 'avatar' is also a one-time unlock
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

  IF v_item.category IN ('frame', 'flair', 'avatar') AND v_existing.id IS NOT NULL AND v_existing.quantity > 0 THEN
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

-- 5. Update equip_cosmetic to support p_kind = 'avatar'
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
      v_clean := left(trim(p_value), 18);
      IF char_length(v_clean) < 2 THEN
        RAISE EXCEPTION 'Flair must be at least 2 characters.';
      END IF;
    ELSE
      v_clean := NULL;
    END IF;

    PERFORM set_config('app.bypass_profile_guard', 'true', true);
    UPDATE public.profiles SET equipped_flair = v_clean WHERE id = v_user_id;

  ELSIF p_kind = 'avatar' THEN
    IF p_value IS NOT NULL THEN
      v_clean := trim(p_value);
      IF v_clean LIKE 'sig:%' THEN
        SELECT EXISTS (
          SELECT 1 FROM public.user_inventory
          WHERE user_id = v_user_id AND item_id = 'avatar_signature' AND quantity > 0
        ) INTO v_owned;
        IF NOT v_owned THEN
          RAISE EXCEPTION 'Unlock Signature Initials Avatar in the Shop first.';
        END IF;
      ELSIF v_clean LIKE 'icon:%' THEN
        SELECT EXISTS (
          SELECT 1 FROM public.user_inventory
          WHERE user_id = v_user_id AND item_id = 'avatar_icon_pack' AND quantity > 0
        ) INTO v_owned;
        IF NOT v_owned THEN
          RAISE EXCEPTION 'Unlock Custom Icon & Color in the Shop first.';
        END IF;
      ELSE
        RAISE EXCEPTION 'Invalid avatar format.';
      END IF;
    ELSE
      v_clean := NULL;
    END IF;

    PERFORM set_config('app.bypass_profile_guard', 'true', true);
    UPDATE public.profiles SET avatar_url = v_clean WHERE id = v_user_id;

  ELSE
    RAISE EXCEPTION 'Invalid cosmetic kind: %', p_kind;
  END IF;
END;
$$;
