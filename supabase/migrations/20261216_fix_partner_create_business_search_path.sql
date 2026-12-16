-- ============================================================================
-- Partner portal: create-business RPC + owner invitation activation
-- Date: 2026-12-16
--
-- 1. partner_create_client_business was created with SET search_path = public.
--    On Supabase, pgcrypto lives in the `extensions` schema, so gen_random_bytes()
--    and digest() are not visible at runtime and the RPC fails with:
--      code 42883: function gen_random_bytes(integer) does not exist
-- 2. The invitation link returned by the RPC was ignored by Register.tsx and a
--    normal signup created a duplicate business. The owner now adopts the
--    existing tenant when the signed invitation token is supplied in metadata.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Create-business RPC: make pgcrypto functions visible
-- ---------------------------------------------------------------------------
ALTER FUNCTION public.partner_create_client_business(JSONB)
  SET search_path = public, extensions;

REVOKE ALL ON FUNCTION public.partner_create_client_business(JSONB) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.partner_create_client_business(JSONB) TO authenticated;

-- ---------------------------------------------------------------------------
-- 2. Public validation RPC used by /register?invite=<token>
--    Returns only non-sensitive business details; token_hash is never exposed.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_business_owner_invitation(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_hash TEXT;
  v_inv public.business_owner_invitations%ROWTYPE;
  v_biz public.businesses%ROWTYPE;
BEGIN
  IF NULLIF(BTRIM(COALESCE(p_token, '')), '') IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Lien d''invitation invalide.';
  END IF;

  v_hash := encode(extensions.digest(BTRIM(p_token), 'sha256'), 'hex');

  SELECT * INTO v_inv
  FROM public.business_owner_invitations
  WHERE token_hash = v_hash;

  IF NOT FOUND OR v_inv.status <> 'pending' OR v_inv.expires_at <= now() THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Ce lien d''invitation est invalide ou a expiré.';
  END IF;

  SELECT * INTO v_biz FROM public.businesses WHERE id = v_inv.business_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'L''entreprise liée à cette invitation est introuvable.';
  END IF;

  RETURN jsonb_build_object(
    'business_id', v_biz.id,
    'business_name', v_biz.name,
    'business_type', COALESCE(v_biz.business_type, v_biz.type, 'salon'),
    'owner_name', v_inv.owner_name,
    'owner_email', v_inv.owner_email
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_business_owner_invitation(TEXT) FROM public;
GRANT EXECUTE ON FUNCTION public.get_business_owner_invitation(TEXT) TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. handle_new_user(): adopt the partner-created tenant when invited
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_business_id UUID;
  v_business_type TEXT;
  v_plan_key TEXT;
  v_plan_id UUID;
  v_requested_role TEXT;
  v_invite_token TEXT;
  v_invite_hash TEXT;
  v_inv public.business_owner_invitations%ROWTYPE;
  v_owner_name TEXT;
BEGIN
  v_requested_role := lower(NULLIF(BTRIM(COALESCE(
    NEW.raw_user_meta_data->>'role',
    NEW.raw_user_meta_data->>'role_normalized',
    ''
  )), ''));

  IF v_requested_role = 'partner' THEN
    INSERT INTO public.profiles (id, full_name, role, role_normalized, business_id)
    VALUES (
      NEW.id,
      NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), ''),
      'partner',
      'partner',
      NULL
    )
    ON CONFLICT (id) DO UPDATE SET
      full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
      role = CASE WHEN public.profiles.role = 'super_admin' THEN 'super_admin' ELSE 'partner' END,
      role_normalized = CASE WHEN public.profiles.role = 'super_admin' THEN public.profiles.role_normalized ELSE 'partner' END;

    RETURN NEW;
  END IF;

  -- Invitation du propriétaire créée par un partenaire : reprendre le tenant
  -- existant au lieu d'en créer un doublon.
  v_invite_token := NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data->>'owner_invitation_token', '')), '');

  IF v_invite_token IS NOT NULL THEN
    v_invite_hash := encode(extensions.digest(v_invite_token, 'sha256'), 'hex');

    SELECT * INTO v_inv
    FROM public.business_owner_invitations
    WHERE token_hash = v_invite_hash
    FOR UPDATE;

    IF NOT FOUND OR v_inv.status <> 'pending' THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Lien d''invitation invalide ou déjà utilisé.';
    END IF;

    IF v_inv.expires_at <= now() THEN
      UPDATE public.business_owner_invitations
      SET status = 'expired'
      WHERE id = v_inv.id AND status = 'pending';
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Ce lien d''invitation a expiré.';
    END IF;

    IF lower(BTRIM(COALESCE(NEW.email, ''))) <> lower(BTRIM(v_inv.owner_email)) THEN
      RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Cette invitation est réservée à une autre adresse email.';
    END IF;

    v_business_id := v_inv.business_id;
    v_owner_name := COALESCE(
      NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), ''),
      v_inv.owner_name
    );

    -- Certaines installations n'ont pas de colonne owner_id sur businesses.
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'businesses' AND column_name = 'owner_id'
    ) THEN
      EXECUTE
        'UPDATE public.businesses SET owner_id = $1, owner_name = $2, owner_email = $3, status = ''active'' WHERE id = $4'
        USING NEW.id, v_owner_name, lower(BTRIM(NEW.email)), v_business_id;
    ELSE
      UPDATE public.businesses
      SET owner_name = v_owner_name, owner_email = lower(BTRIM(NEW.email)), status = 'active'
      WHERE id = v_business_id;
    END IF;

    -- Le profil doit exister avant de renseigner accepted_by : la colonne
    -- business_owner_invitations.accepted_by référence public.profiles(id).
    INSERT INTO public.profiles (id, full_name, business_name, business_type, role, business_id)
    VALUES (
      NEW.id,
      v_owner_name,
      (SELECT name FROM public.businesses WHERE id = v_business_id),
      (SELECT COALESCE(business_type, type, 'salon') FROM public.businesses WHERE id = v_business_id),
      'salon_admin',
      v_business_id
    )
    ON CONFLICT (id) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      business_name = EXCLUDED.business_name,
      business_type = EXCLUDED.business_type,
      business_id = EXCLUDED.business_id,
      role = 'salon_admin';

    UPDATE public.business_owner_invitations
    SET status = 'accepted', accepted_at = now(), accepted_by = NEW.id
    WHERE id = v_inv.id AND status = 'pending';

    INSERT INTO public.salon_branches (business_id, name, is_active)
    VALUES (v_business_id, 'Branche principale', true)
    ON CONFLICT DO NOTHING;

    RETURN NEW;
  END IF;

  -- Inscription d'une entreprise cliente standard.
  v_business_type := NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data->>'business_type', '')), '');
  v_plan_key := COALESCE(NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data->>'plan', '')), ''), 'pro');
  v_plan_id := public.resolve_subscription_plan_id(v_plan_key);

  INSERT INTO public.businesses (name, business_type, type, plan_id)
  VALUES (
    COALESCE(NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data->>'business_name', '')), ''), 'Mon entreprise'),
    COALESCE(v_business_type, 'salon'),
    COALESCE(v_business_type, 'salon'),
    v_plan_id
  )
  RETURNING id INTO v_business_id;

  INSERT INTO public.profiles (id, full_name, business_name, business_type, role, business_id)
  VALUES (
    NEW.id,
    NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), ''),
    NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data->>'business_name', '')), ''),
    v_business_type,
    'salon_admin',
    v_business_id
  )
  ON CONFLICT (id) DO UPDATE SET
    business_id = EXCLUDED.business_id,
    business_type = COALESCE(EXCLUDED.business_type, public.profiles.business_type),
    role = 'salon_admin';

  INSERT INTO public.salon_branches (business_id, name, is_active)
  VALUES (v_business_id, 'Branche principale', true)
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. Align payout methods with the partner profile / UI
-- ---------------------------------------------------------------------------
ALTER TABLE public.partner_payout_requests
  DROP CONSTRAINT IF EXISTS partner_payout_requests_payout_method_check;
ALTER TABLE public.partner_payout_requests
  ADD CONSTRAINT partner_payout_requests_payout_method_check
  CHECK (payout_method IN ('moncash', 'natcash', 'bank_transfer', 'cash', 'paypal', 'wise', 'mobile_money', 'other'));

-- ---------------------------------------------------------------------------
-- 5. Reconnect actual commission generation on confirmed partner sales
--    The old subscription trigger is intentionally a no-op; this one fires
--    when a sale becomes paid and delegates to the idempotent RPC.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_partner_commission_from_sale()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event TEXT;
  v_previous_paid INTEGER;
BEGIN
  IF NEW.payment_status <> 'paid' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.payment_status = 'paid' THEN
    RETURN NEW;
  END IF;

  IF NEW.payment_reference IS NULL OR BTRIM(NEW.payment_reference) = '' THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*) INTO v_previous_paid
  FROM public.partner_sales
  WHERE business_id = NEW.business_id
    AND payment_status = 'paid'
    AND id <> NEW.id
    AND created_at <= NEW.created_at;

  v_event := CASE WHEN v_previous_paid = 0 THEN 'initial_payment' ELSE 'renewal' END;

  PERFORM public.record_partner_commission_from_payment(
    NEW.business_id,
    NEW.subscription_id,
    NEW.payment_reference,
    NEW.amount,
    COALESCE(NEW.currency_code, 'HTG'),
    v_event,
    NEW.id
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_partner_sale_commission ON public.partner_sales;
CREATE TRIGGER trg_partner_sale_commission
  AFTER INSERT OR UPDATE OF payment_status ON public.partner_sales
  FOR EACH ROW EXECUTE FUNCTION public.record_partner_commission_from_sale();
