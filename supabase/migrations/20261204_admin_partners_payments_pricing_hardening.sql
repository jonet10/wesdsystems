-- ════════════════════════════════════════════════════════════════════════════
-- Migration 20261204:
--   • PayPal configuration (public settings in app_config + server-only secret)
--   • International pricing configuration (currency conversion)
--   • Hardening of admin RPCs (partner review, app config, subscription plans)
--   • Cleanup of the security probe key
--
-- Safe to run several times. Execute from the Supabase SQL Editor.
-- ════════════════════════════════════════════════════════════════════════════

-- ---------------------------------------------------------------------------
-- 0. Super admin helper (idempotent)
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_user_role() = 'super_admin', false);
$$;

GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;

-- ---------------------------------------------------------------------------
-- 1. Server-only secrets table
--    No RLS policy is created on purpose: only the service role may read it.
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.app_secrets (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL
);

ALTER TABLE public.app_secrets ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.app_secrets FROM anon, authenticated, public;
GRANT ALL ON public.app_secrets TO service_role;

-- Super admin can write a secret (but never read it back from the browser).
CREATE OR REPLACE FUNCTION public.set_app_secret(
  p_key TEXT,
  p_value TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Accès réservé au super administrateur.';
  END IF;

  IF p_key IS NULL OR btrim(p_key) = '' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Clé de secret invalide.';
  END IF;

  INSERT INTO public.app_secrets (key, value, updated_at, updated_by)
  VALUES (p_key, COALESCE(p_value, ''), now(), auth.uid())
  ON CONFLICT (key) DO UPDATE SET
    value = EXCLUDED.value,
    updated_at = now(),
    updated_by = auth.uid();
END;
$$;

REVOKE ALL ON FUNCTION public.set_app_secret(TEXT, TEXT) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.set_app_secret(TEXT, TEXT) TO authenticated;

-- Read helper reserved to server-side code (Edge Functions / service role).
CREATE OR REPLACE FUNCTION public.get_app_secret(p_key TEXT)
RETURNS TEXT
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT value FROM public.app_secrets WHERE key = p_key;
$$;

REVOKE ALL ON FUNCTION public.get_app_secret(TEXT) FROM anon, authenticated, public;
GRANT EXECUTE ON FUNCTION public.get_app_secret(TEXT) TO service_role;

-- The PayPal client secret is intentionally NOT seeded here: it must never be
-- committed to the repository. Configure it once from the admin panel
-- (Paramètres → PayPal), which stores it server-side in public.app_secrets
-- through the set_app_secret() RPC.

-- ---------------------------------------------------------------------------
-- 2. Public platform configuration (PayPal + international pricing)
-- ---------------------------------------------------------------------------

INSERT INTO public.app_config (key, value, description) VALUES
  ('paypal_enabled', 'true', 'Activer PayPal comme moyen de paiement des abonnements'),
  ('paypal_mode', 'live', 'Environnement PayPal : sandbox ou live'),
  ('paypal_client_id',
   'BAA0xs6Ki9toPQxWLA3M4QXzioqI_W8VVuxkSaOz7jzecH15wNex1LgLbBFSHQUSfzcf6oez3WAuyGJfQ4',
   'Client ID public de l''application PayPal'),
  ('pricing_international_enabled', 'false', 'Activer la conversion des prix par devise'),
  ('pricing_international_base_currency', 'HTG', 'Devise de référence des prix des plans'),
  ('pricing_international_exchange_rates', '{}',
   'Taux de change JSON : { "USD": 132, "EUR": 143 } = 1 unité = X devise de référence')
ON CONFLICT (key) DO NOTHING;

-- The secret must never live in app_config (publicly readable).
DELETE FROM public.app_config WHERE key = 'paypal_client_secret';

-- Remove the security probe row created during the audit.
DELETE FROM public.app_config WHERE key = 'x_probe_should_fail';

-- ---------------------------------------------------------------------------
-- 3. Harden app config RPC
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.upsert_app_config(
  p_key TEXT,
  p_value TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Accès réservé au super administrateur.';
  END IF;

  INSERT INTO public.app_config (key, value, updated_at, updated_by)
  VALUES (p_key, COALESCE(p_value, ''), now(), auth.uid())
  ON CONFLICT (key) DO UPDATE SET
    value = EXCLUDED.value,
    updated_at = now(),
    updated_by = auth.uid();
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_app_config(TEXT, TEXT) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.upsert_app_config(TEXT, TEXT) TO authenticated;

-- ---------------------------------------------------------------------------
-- 4. Fix partner review RPC
--    `RAISE EXCEPTION 'CODE' USING MESSAGE = '...'` is invalid in PostgreSQL
--    because the format string and the MESSAGE option cannot be combined.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.review_partner_application(
  p_partner_id UUID,
  p_status TEXT,
  p_rejection_reason TEXT DEFAULT NULL,
  p_partner_tier_id UUID DEFAULT NULL
)
RETURNS public.partners
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_partner public.partners%ROWTYPE;
  v_code TEXT;
  v_title TEXT;
  v_message TEXT;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Accès réservé au super administrateur.';
  END IF;

  SELECT * INTO v_partner
  FROM public.partners
  WHERE id = p_partner_id
  FOR UPDATE;

  IF v_partner.id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Demande partenaire introuvable.';
  END IF;

  IF p_status NOT IN ('approved', 'rejected', 'suspended', 'pending') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Statut partenaire invalide.';
  END IF;

  IF p_status = 'approved' THEN
    v_code := public.generate_partner_code(COALESCE(v_partner.full_name, v_partner.display_name));
    UPDATE public.partners
    SET
      status = 'approved',
      referral_code = v_code,
      referral_url = 'https://wesdsystems.store/register?ref=' || v_code,
      partner_tier_id = COALESCE(p_partner_tier_id, partner_tier_id),
      rejection_reason = NULL,
      reviewed_at = now(),
      reviewed_by = auth.uid(),
      approved_at = now(),
      approved_by = auth.uid(),
      code_generated_at = now(),
      updated_at = now()
    WHERE id = p_partner_id
    RETURNING * INTO v_partner;

    v_title := 'Votre demande de partenariat a été approuvée';
    v_message := format(
      'Bonjour %s,%s%sVotre code partenaire: %s%sLien de parrainage: %s',
      COALESCE(v_partner.display_name, 'Partenaire'),
      E'\n\n',
      'Votre demande a été approuvée.' || E'\n\n',
      COALESCE(v_partner.referral_code, v_code),
      E'\n',
      COALESCE(v_partner.referral_url, 'https://wesdsystems.store/register?ref=' || v_code)
    );
  ELSIF p_status = 'rejected' THEN
    UPDATE public.partners
    SET
      status = 'rejected',
      rejection_reason = NULLIF(btrim(COALESCE(p_rejection_reason, '')), ''),
      reviewed_at = now(),
      reviewed_by = auth.uid(),
      approved_at = NULL,
      approved_by = NULL,
      updated_at = now()
    WHERE id = p_partner_id
    RETURNING * INTO v_partner;

    v_title := 'Votre demande de partenariat a été refusée';
    v_message := CASE
      WHEN v_partner.rejection_reason IS NULL THEN
        'Votre demande n''a pas été approuvée.'
      ELSE
        'Votre demande n''a pas été approuvée.' || E'\n\nRaison: ' || v_partner.rejection_reason
    END;
  ELSIF p_status = 'suspended' THEN
    UPDATE public.partners
    SET
      status = 'suspended',
      reviewed_at = now(),
      reviewed_by = auth.uid(),
      updated_at = now()
    WHERE id = p_partner_id
    RETURNING * INTO v_partner;

    v_title := 'Votre compte partenaire a été suspendu';
    v_message := 'Votre demande de partenariat a été suspendue par le Super Admin.';
  ELSE
    UPDATE public.partners
    SET
      status = 'pending',
      reviewed_at = NULL,
      reviewed_by = NULL,
      updated_at = now()
    WHERE id = p_partner_id
    RETURNING * INTO v_partner;

    v_title := 'Votre demande de partenariat est en attente';
    v_message := 'Votre demande a bien été reçue et reste en attente de validation.';
  END IF;

  PERFORM public.log_partner_application(
    v_partner.id,
    v_partner.user_id,
    'review_' || p_status,
    'success',
    jsonb_build_object(
      'status', p_status,
      'partner_tier_id', p_partner_tier_id,
      'reviewed_by', auth.uid(),
      'rejection_reason', p_rejection_reason
    )
  );

  IF v_partner.user_id IS NOT NULL THEN
    PERFORM public.send_notification(
      v_partner.user_id,
      NULL,
      'partner_application',
      v_title,
      v_message,
      jsonb_build_object(
        'partner_id', v_partner.id,
        'status', p_status,
        'referral_code', v_partner.referral_code,
        'referral_url', v_partner.referral_url
      )
    );
  END IF;

  RETURN v_partner;
END;
$$;

REVOKE ALL ON FUNCTION public.review_partner_application(UUID, TEXT, TEXT, UUID) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.review_partner_application(UUID, TEXT, TEXT, UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 5. Harden subscription plan RPCs
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.manage_subscription_plan(
  p_id UUID,
  p_name TEXT,
  p_monthly_price NUMERIC(12,2),
  p_yearly_price NUMERIC(12,2),
  p_max_businesses INTEGER,
  p_max_branches INTEGER,
  p_max_staff INTEGER,
  p_active BOOLEAN,
  p_description TEXT,
  p_features JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_plan_id UUID;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Accès réservé au super administrateur.';
  END IF;

  IF p_id IS NOT NULL THEN
    UPDATE public.subscription_plans
    SET
      name            = p_name,
      monthly_price   = p_monthly_price,
      yearly_price    = p_yearly_price,
      max_businesses  = NULLIF(p_max_businesses, 0),
      max_branches    = NULLIF(p_max_branches, 0),
      max_staff       = NULLIF(p_max_staff, 0),
      active          = p_active,
      description     = NULLIF(p_description, ''),
      updated_at      = now()
    WHERE id = p_id
    RETURNING id INTO v_plan_id;

    IF v_plan_id IS NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Plan introuvable.';
    END IF;

    DELETE FROM public.subscription_features WHERE plan_id = v_plan_id;
  ELSE
    INSERT INTO public.subscription_plans (
      name, monthly_price, yearly_price,
      max_businesses, max_branches, max_staff,
      active, description
    ) VALUES (
      p_name, p_monthly_price, p_yearly_price,
      NULLIF(p_max_businesses, 0), NULLIF(p_max_branches, 0), NULLIF(p_max_staff, 0),
      p_active, NULLIF(p_description, '')
    )
    RETURNING id INTO v_plan_id;
  END IF;

  IF p_features IS NOT NULL AND jsonb_typeof(p_features) = 'array' THEN
    INSERT INTO public.subscription_features (plan_id, feature_key, enabled, feature_label, feature_group, sort_order)
    SELECT
      v_plan_id,
      f->>'feature_key',
      COALESCE((f->>'enabled')::BOOLEAN, true),
      f->>'feature_label',
      f->>'feature_group',
      COALESCE((f->>'sort_order')::INTEGER, 0)
    FROM jsonb_array_elements(p_features) AS f;
  END IF;

  RETURN v_plan_id;
END;
$$;

REVOKE ALL ON FUNCTION public.manage_subscription_plan(UUID, TEXT, NUMERIC, NUMERIC, INTEGER, INTEGER, INTEGER, BOOLEAN, TEXT, JSONB) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.manage_subscription_plan(UUID, TEXT, NUMERIC, NUMERIC, INTEGER, INTEGER, INTEGER, BOOLEAN, TEXT, JSONB) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_subscription_plan(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Accès réservé au super administrateur.';
  END IF;

  DELETE FROM public.subscription_features WHERE plan_id = p_id;
  DELETE FROM public.subscription_plans WHERE id = p_id;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_subscription_plan(UUID) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.delete_subscription_plan(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.toggle_subscription_plan_active(p_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_active BOOLEAN;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Accès réservé au super administrateur.';
  END IF;

  UPDATE public.subscription_plans
  SET active = NOT active, updated_at = now()
  WHERE id = p_id
  RETURNING active INTO v_active;

  RETURN v_active;
END;
$$;

REVOKE ALL ON FUNCTION public.toggle_subscription_plan_active(UUID) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.toggle_subscription_plan_active(UUID) TO authenticated;

-- ---------------------------------------------------------------------------
-- 6. Verification (optional output)
-- ---------------------------------------------------------------------------

SELECT key, value
FROM public.app_config
WHERE key IN (
  'paypal_enabled',
  'paypal_mode',
  'paypal_client_id',
  'pricing_international_enabled',
  'pricing_international_base_currency',
  'pricing_international_exchange_rates'
)
ORDER BY key;
