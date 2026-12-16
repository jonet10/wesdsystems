-- ============================================================================
-- WESD SYSTEMS — RESTRUCTURATION COMPLÈTE DU MODULE PARTENAIRE (Shopify-like)
-- Date: 2026-12-15
-- Idempotent & rétrocompatible avec les données existantes.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- 1. Compatibilité types d'entreprises & statut partenaire ('approved'/'active')
-- ---------------------------------------------------------------------------

ALTER TABLE public.businesses DROP CONSTRAINT IF EXISTS businesses_type_check;
ALTER TABLE public.businesses ADD CONSTRAINT businesses_type_check
  CHECK (type = ANY (ARRAY[
    'salon'::text,
    'pharmacie'::text,
    'restaurant'::text,
    'bar'::text,
    'market'::text,
    'boutique'::text,
    'auto_parts'::text,
    'school'::text,
    'school_payments'::text,
    'stationery'::text,
    'hardware'::text,
    'grocery'::text
  ]));

ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS created_by_partner_id UUID REFERENCES public.partners(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS owner_name TEXT,
  ADD COLUMN IF NOT EXISTS owner_email TEXT,
  ADD COLUMN IF NOT EXISTS phone TEXT,
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS country_code TEXT DEFAULT 'HT',
  ADD COLUMN IF NOT EXISTS currency_code VARCHAR(8) DEFAULT 'HTG',
  ADD COLUMN IF NOT EXISTS language_code VARCHAR(8) DEFAULT 'fr',
  ADD COLUMN IF NOT EXISTS notes TEXT;

ALTER TABLE public.partners
  ADD COLUMN IF NOT EXISTS can_create_businesses BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS default_currency VARCHAR(8) NOT NULL DEFAULT 'HTG';

-- Corriger le bug critique 'approved' vs 'active' dans les triggers de parrainage
CREATE OR REPLACE FUNCTION public.resolve_business_partner_referral()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  matched_partner_id UUID;
BEGIN
  IF NEW.referred_by_partner_id IS NULL AND NEW.referred_by_partner_code IS NOT NULL THEN
    SELECT id INTO matched_partner_id
    FROM public.partners
    WHERE referral_code = NEW.referred_by_partner_code
      AND status IN ('approved', 'active')
    LIMIT 1;

    IF matched_partner_id IS NOT NULL THEN
      NEW.referred_by_partner_id := matched_partner_id;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_partner_referral_from_profile()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.business_id IS NOT NULL AND NEW.partner_referral_code IS NOT NULL THEN
    UPDATE public.businesses b
      SET referred_by_partner_id = p.id
    FROM public.partners p
    WHERE b.id = NEW.business_id
      AND p.referral_code = NEW.partner_referral_code
      AND p.status IN ('approved', 'active')
      AND b.referred_by_partner_id IS NULL;
  END IF;

  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Rôles partenaires (Apporteur, Revendeur, Gestionnaire)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.partner_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  role_type TEXT NOT NULL CHECK (role_type IN ('referrer', 'reseller', 'manager')),
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (partner_id, role_type)
);

-- Seed rétrocompatible : attribuer les rôles par défaut aux partenaires existants
INSERT INTO public.partner_roles (partner_id, role_type, is_enabled)
SELECT p.id, r.role_type, true
FROM public.partners p
CROSS JOIN (VALUES ('referrer'), ('reseller'), ('manager')) AS r(role_type)
ON CONFLICT (partner_id, role_type) DO NOTHING;

-- Trigger pour attribuer les rôles par défaut aux nouveaux partenaires
CREATE OR REPLACE FUNCTION public.seed_default_partner_roles()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  INSERT INTO public.partner_roles (partner_id, role_type, is_enabled)
  VALUES
    (NEW.id, 'referrer', true),
    (NEW.id, 'reseller', true),
    (NEW.id, 'manager', true)
  ON CONFLICT (partner_id, role_type) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_seed_default_partner_roles ON public.partners;
CREATE TRIGGER trg_seed_default_partner_roles
  AFTER INSERT ON public.partners
  FOR EACH ROW EXECUTE FUNCTION public.seed_default_partner_roles();

-- ---------------------------------------------------------------------------
-- 3. Règles de commissions configurables par rôle
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.partner_commission_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_type TEXT NOT NULL CHECK (role_type IN ('referrer', 'reseller', 'manager')),
  trigger_event TEXT NOT NULL CHECK (trigger_event IN ('initial_payment', 'renewal', 'upgrade', 'management_fee')),
  commission_mode TEXT NOT NULL DEFAULT 'percentage' CHECK (commission_mode IN ('percentage', 'fixed')),
  rate_value NUMERIC(8,2) NOT NULL DEFAULT 0,
  fixed_amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (role_type, trigger_event)
);

INSERT INTO public.partner_commission_rules (role_type, trigger_event, commission_mode, rate_value, fixed_amount, is_active, description)
VALUES
  ('referrer', 'initial_payment', 'percentage', 15, 0, true, 'Commission apporteur d''affaires sur le 1er paiement'),
  ('referrer', 'renewal', 'percentage', 10, 0, true, 'Commission récurrente apporteur d''affaires'),
  ('reseller', 'initial_payment', 'percentage', 20, 0, true, 'Commission revendeur sur vente initiale'),
  ('reseller', 'renewal', 'percentage', 15, 0, true, 'Commission revendeur sur renouvellement'),
  ('reseller', 'upgrade', 'percentage', 15, 0, true, 'Commission revendeur sur montée de plan'),
  ('manager', 'management_fee', 'percentage', 10, 0, true, 'Commission gestionnaire sur encaissements suivis')
ON CONFLICT (role_type, trigger_event) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 4. Portefeuille multi-entreprises & Autorisations explicites
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.partner_businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  relationship_type TEXT NOT NULL DEFAULT 'referrer' CHECK (relationship_type IN ('referrer', 'reseller', 'manager', 'creator')),
  access_status TEXT NOT NULL DEFAULT 'none' CHECK (access_status IN ('none', 'pending_approval', 'authorized', 'revoked')),
  access_scopes JSONB NOT NULL DEFAULT '{"view_overview":true,"view_subscriptions":true,"view_invoices":false,"assist_support":true}'::jsonb,
  authorized_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  authorized_at TIMESTAMPTZ,
  revoked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  revoked_at TIMESTAMPTZ,
  idempotency_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (partner_id, business_id)
);

CREATE INDEX IF NOT EXISTS idx_partner_businesses_partner ON public.partner_businesses (partner_id);
CREATE INDEX IF NOT EXISTS idx_partner_businesses_business ON public.partner_businesses (business_id);

-- Backfill rétrocompatible depuis businesses.referred_by_partner_id
INSERT INTO public.partner_businesses (partner_id, business_id, relationship_type, access_status)
SELECT b.referred_by_partner_id, b.id, 'referrer', 'none'
FROM public.businesses b
WHERE b.referred_by_partner_id IS NOT NULL
ON CONFLICT (partner_id, business_id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- 5. Invitations sécurisées des propriétaires (sans mot de passe partagé)
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.business_owner_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  invited_by_partner_id UUID REFERENCES public.partners(id) ON DELETE SET NULL,
  owner_name TEXT NOT NULL,
  owner_email TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'expired', 'revoked')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at TIMESTAMPTZ,
  accepted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 6. Prospects (Leads), Ventes, Assistance & Audit
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.partner_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  business_type TEXT,
  estimated_plan TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'qualified', 'converted', 'lost')),
  converted_business_id UUID REFERENCES public.businesses(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.partner_sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  subscription_id UUID REFERENCES public.business_subscriptions(id) ON DELETE SET NULL,
  plan_id UUID REFERENCES public.subscription_plans(id) ON DELETE SET NULL,
  amount NUMERIC(14,2) NOT NULL DEFAULT 0,
  currency_code VARCHAR(8) NOT NULL DEFAULT 'HTG',
  payment_method TEXT,
  payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'failed', 'refunded')),
  payment_reference TEXT UNIQUE,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.partner_support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed')),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.partner_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID REFERENCES public.partners(id) ON DELETE CASCADE,
  business_id UUID REFERENCES public.businesses(id) ON DELETE SET NULL,
  actor_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_partner_audit_logs_partner ON public.partner_audit_logs (partner_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- 7. Durcissement des commissions & prévention des doublons
-- ---------------------------------------------------------------------------

ALTER TABLE public.partner_commissions
  ADD COLUMN IF NOT EXISTS partner_role TEXT DEFAULT 'referrer' CHECK (partner_role IN ('referrer', 'reseller', 'manager')),
  ADD COLUMN IF NOT EXISTS payment_id UUID,
  ADD COLUMN IF NOT EXISTS payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS idempotency_key TEXT,
  ADD COLUMN IF NOT EXISTS validated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS validated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

ALTER TABLE public.partner_commissions DROP CONSTRAINT IF EXISTS partner_commissions_status_check;
ALTER TABLE public.partner_commissions ADD CONSTRAINT partner_commissions_status_check
  CHECK (status IN ('pending', 'validated', 'available', 'paid', 'reversed', 'cancelled'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_partner_commissions_idempotency
  ON public.partner_commissions (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- Empêcher la génération de commissions en double sur de simples UPDATE de business_subscriptions
-- Désormais, seules les validations de paiement encaissé génèrent des commissions.
CREATE OR REPLACE FUNCTION public.record_partner_commission_from_subscription()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Remplacé par le moteur basé sur paiements encaissés (record_partner_commission_from_payment)
  -- afin d'éviter les doublons sur UPDATE et les commissions sur essais gratuits.
  RETURN NEW;
END;
$$;

-- Fonction sécurisée de calcul de commission sur paiement encaissé (idempotente)
CREATE OR REPLACE FUNCTION public.record_partner_commission_from_payment(
  p_business_id UUID,
  p_subscription_id UUID,
  p_payment_reference TEXT,
  p_amount NUMERIC,
  p_currency_code TEXT DEFAULT 'HTG',
  p_trigger_event TEXT DEFAULT 'initial_payment',
  p_payment_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_partner public.partners%ROWTYPE;
  v_wallet_id UUID;
  v_rule public.partner_commission_rules%ROWTYPE;
  v_tier public.partner_tiers%ROWTYPE;
  v_rel RECORD;
  v_role TEXT := 'referrer';
  v_rate NUMERIC(8,2) := 0;
  v_commission_amount NUMERIC(14,2) := 0;
  v_idempotency TEXT;
  v_commission_id UUID;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN NULL;
  END IF;

  IF p_payment_reference IS NULL OR btrim(p_payment_reference) = '' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Référence de paiement requise pour la commission.';
  END IF;

  -- Trouver le partenaire associé (via partner_businesses ou businesses.referred_by_partner_id)
  SELECT pb.partner_id, pb.relationship_type INTO v_rel
  FROM public.partner_businesses pb
  WHERE pb.business_id = p_business_id
  ORDER BY pb.created_at ASC
  LIMIT 1;

  IF v_rel.partner_id IS NULL THEN
    SELECT b.referred_by_partner_id AS partner_id, 'referrer'::text AS relationship_type INTO v_rel
    FROM public.businesses b
    WHERE b.id = p_business_id;
  END IF;

  IF v_rel.partner_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_partner FROM public.partners WHERE id = v_rel.partner_id;
  IF v_partner.id IS NULL OR v_partner.status NOT IN ('approved', 'active') THEN
    RETURN NULL;
  END IF;

  v_role := CASE
    WHEN v_rel.relationship_type IN ('reseller', 'creator') THEN 'reseller'
    WHEN v_rel.relationship_type = 'manager' THEN 'manager'
    ELSE 'referrer'
  END;

  v_idempotency := format('comm:%s:%s:%s', v_partner.id, p_payment_reference, v_role);

  -- Vérification anti-doublon stricte
  SELECT id INTO v_commission_id FROM public.partner_commissions WHERE idempotency_key = v_idempotency;
  IF v_commission_id IS NOT NULL THEN
    RETURN v_commission_id;
  END IF;

  -- Lire règle de commission active pour ce rôle
  SELECT * INTO v_rule
  FROM public.partner_commission_rules
  WHERE role_type = v_role AND trigger_event = p_trigger_event AND is_active = true
  LIMIT 1;

  IF v_rule.id IS NOT NULL THEN
    IF v_rule.commission_mode = 'fixed' THEN
      v_commission_amount := v_rule.fixed_amount;
      v_rate := 0;
    ELSE
      v_rate := v_rule.rate_value;
      v_commission_amount := ROUND(p_amount * (v_rate / 100.0), 2);
    END IF;
  ELSE
    SELECT * INTO v_tier FROM public.partner_tiers WHERE id = v_partner.partner_tier_id;
    v_rate := COALESCE(v_tier.recurring_commission_rate, 10);
    v_commission_amount := ROUND(p_amount * (v_rate / 100.0), 2);
  END IF;

  IF v_commission_amount <= 0 THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_wallet_id FROM public.partner_wallets WHERE partner_id = v_partner.id;
  IF v_wallet_id IS NULL THEN
    INSERT INTO public.partner_wallets (partner_id, currency_code)
    VALUES (v_partner.id, COALESCE(p_currency_code, 'HTG'))
    RETURNING id INTO v_wallet_id;
  END IF;

  INSERT INTO public.partner_commissions (
    partner_id, wallet_id, business_id, business_subscription_id,
    commission_type, source_event, rate_value, base_amount, amount,
    currency_code, status, partner_role, payment_id, payment_reference,
    idempotency_key, validated_at, notes
  )
  VALUES (
    v_partner.id, v_wallet_id, p_business_id, p_subscription_id,
    CASE WHEN v_rule.commission_mode = 'fixed' THEN 'fixed' ELSE 'recurring' END,
    CASE WHEN p_trigger_event = 'initial_payment' THEN 'created' WHEN p_trigger_event = 'upgrade' THEN 'upgraded' ELSE 'renewed' END,
    v_rate, p_amount, v_commission_amount,
    COALESCE(p_currency_code, 'HTG'), 'available', v_role, p_payment_id, p_payment_reference,
    v_idempotency, now(), format('Commission %s sur paiement %s', v_role, p_payment_reference)
  )
  RETURNING id INTO v_commission_id;

  RETURN v_commission_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- 8. RPCs Sécurisées (Création entreprise, Autorisations, Retraits, Admin)
-- ---------------------------------------------------------------------------

-- A. Création transactionnelle & idempotente d'entreprise par le partenaire
CREATE OR REPLACE FUNCTION public.partner_create_client_business(p_payload JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
-- pgcrypto lives in the `extensions` schema on Supabase; without it the
-- invitation token generation fails at runtime with "gen_random_bytes does not exist".
SET search_path = public, extensions
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_partner public.partners%ROWTYPE;
  v_business_name TEXT := btrim(COALESCE(p_payload->>'business_name', ''));
  v_owner_name TEXT := btrim(COALESCE(p_payload->>'owner_name', ''));
  v_owner_email TEXT := lower(btrim(COALESCE(p_payload->>'owner_email', '')));
  v_phone TEXT := nullif(btrim(COALESCE(p_payload->>'phone', '')), '');
  v_address TEXT := nullif(btrim(COALESCE(p_payload->>'address', '')), '');
  v_country_code TEXT := upper(COALESCE(nullif(btrim(p_payload->>'country_code'), ''), 'HT'));
  v_business_type TEXT := COALESCE(nullif(btrim(p_payload->>'business_type'), ''), 'salon');
  v_currency_code TEXT := upper(COALESCE(nullif(btrim(p_payload->>'currency_code'), ''), 'HTG'));
  v_language_code TEXT := lower(COALESCE(nullif(btrim(p_payload->>'language_code'), ''), 'fr'));
  v_plan_key TEXT := COALESCE(nullif(btrim(p_payload->>'plan_id'), ''), 'pro');
  v_notes TEXT := nullif(btrim(COALESCE(p_payload->>'notes', '')), '');
  v_idempotency_key TEXT := nullif(btrim(COALESCE(p_payload->>'idempotency_key', '')), '');
  v_existing_pb public.partner_businesses%ROWTYPE;
  v_plan_id UUID;
  v_business_id UUID;
  v_raw_token TEXT;
  v_token_hash TEXT;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Authentification requise.';
  END IF;

  SELECT * INTO v_partner FROM public.partners WHERE user_id = v_user_id LIMIT 1;
  IF v_partner.id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Compte partenaire introuvable.';
  END IF;

  IF v_partner.status NOT IN ('approved', 'active') THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Votre compte partenaire doit être approuvé et actif pour créer une entreprise.';
  END IF;

  IF NOT v_partner.can_create_businesses THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'La création d''entreprise est désactivée pour votre compte.';
  END IF;

  IF v_business_name = '' OR v_owner_name = '' OR v_owner_email = '' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Le nom de l''entreprise, le nom du propriétaire et son email sont obligatoires.';
  END IF;

  -- Idempotence : si déjà créée avec la même clé
  IF v_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing_pb
    FROM public.partner_businesses
    WHERE partner_id = v_partner.id AND idempotency_key = v_idempotency_key
    LIMIT 1;
    IF v_existing_pb.id IS NOT NULL THEN
      RETURN jsonb_build_object(
        'business_id', v_existing_pb.business_id,
        'idempotent_hit', true
      );
    END IF;
  END IF;

  -- Anti-doublon : vérifier entreprise existante avec même nom + email propriétaire
  IF EXISTS (
    SELECT 1 FROM public.businesses
    WHERE lower(name) = lower(v_business_name)
      AND lower(COALESCE(owner_email, '')) = v_owner_email
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23505', MESSAGE = 'Une entreprise avec ce nom et cet email propriétaire existe déjà.';
  END IF;

  -- Résoudre le plan d'abonnement
  SELECT id INTO v_plan_id
  FROM public.subscription_plans
  WHERE id::text = v_plan_key OR lower(name) = lower(v_plan_key)
  LIMIT 1;

  IF v_plan_id IS NULL THEN
    SELECT id INTO v_plan_id FROM public.subscription_plans ORDER BY monthly_price ASC LIMIT 1;
  END IF;

  -- Créer le tenant indépendant (aucun rôle super admin donné au partenaire)
  INSERT INTO public.businesses (
    name, business_type, type, plan_id,
    referred_by_partner_id, referred_by_partner_code, created_by_partner_id,
    owner_name, owner_email, phone, address,
    country_code, currency_code, language_code, notes, status
  )
  VALUES (
    v_business_name, v_business_type, v_business_type, v_plan_id,
    v_partner.id, v_partner.referral_code, v_partner.id,
    v_owner_name, v_owner_email, v_phone, v_address,
    v_country_code, v_currency_code, v_language_code, v_notes, 'pending'
  )
  RETURNING id INTO v_business_id;

  -- Créer la branche par défaut si la table salon_branches existe
  IF to_regclass('public.salon_branches') IS NOT NULL THEN
    INSERT INTO public.salon_branches (business_id, name, is_active)
    VALUES (v_business_id, 'Branche principale', true)
    ON CONFLICT DO NOTHING;
  END IF;

  -- Associer au portefeuille partenaire (accès opérationnel en attente d'autorisation propriétaire)
  INSERT INTO public.partner_businesses (
    partner_id, business_id, relationship_type, access_status, idempotency_key
  )
  VALUES (
    v_partner.id, v_business_id, 'creator', 'pending_approval', v_idempotency_key
  );

  -- Générer une invitation sécurisée sans mot de passe
  v_raw_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(v_raw_token, 'sha256'), 'hex');

  INSERT INTO public.business_owner_invitations (
    business_id, invited_by_partner_id, owner_name, owner_email, token_hash, status
  )
  VALUES (
    v_business_id, v_partner.id, v_owner_name, v_owner_email, v_token_hash, 'pending'
  );

  -- Journal d'audit
  INSERT INTO public.partner_audit_logs (
    partner_id, business_id, actor_user_id, action, entity_type, entity_id, metadata
  )
  VALUES (
    v_partner.id, v_business_id, v_user_id, 'business_created', 'businesses', v_business_id,
    jsonb_build_object('business_name', v_business_name, 'owner_email', v_owner_email, 'business_type', v_business_type)
  );

  RETURN jsonb_build_object(
    'business_id', v_business_id,
    'invitation_token', v_raw_token,
    'idempotent_hit', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.partner_create_client_business(JSONB) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.partner_create_client_business(JSONB) TO authenticated;

-- B. Révocation immédiate / Octroi d'autorisation par le propriétaire ou super_admin
CREATE OR REPLACE FUNCTION public.set_partner_business_access(
  p_business_id UUID,
  p_partner_id UUID,
  p_access_status TEXT,
  p_scopes JSONB DEFAULT NULL
)
RETURNS public.partner_businesses
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_row public.partner_businesses%ROWTYPE;
BEGIN
  IF NOT (
    public.is_super_admin()
    OR public.current_user_business_id() = p_business_id
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Seul le propriétaire de l''entreprise ou un administrateur peut modifier cette autorisation.';
  END IF;

  IF p_access_status NOT IN ('authorized', 'revoked', 'none') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Statut d''autorisation invalide.';
  END IF;

  UPDATE public.partner_businesses
  SET
    access_status = p_access_status,
    access_scopes = COALESCE(p_scopes, access_scopes),
    authorized_by = CASE WHEN p_access_status = 'authorized' THEN v_user_id ELSE authorized_by END,
    authorized_at = CASE WHEN p_access_status = 'authorized' THEN now() ELSE authorized_at END,
    revoked_by = CASE WHEN p_access_status = 'revoked' THEN v_user_id ELSE revoked_by END,
    revoked_at = CASE WHEN p_access_status = 'revoked' THEN now() ELSE revoked_at END,
    updated_at = now()
  WHERE business_id = p_business_id AND partner_id = p_partner_id
  RETURNING * INTO v_row;

  INSERT INTO public.partner_audit_logs (
    partner_id, business_id, actor_user_id, action, entity_type, entity_id, metadata
  )
  VALUES (
    p_partner_id, p_business_id, v_user_id, 'access_' || p_access_status, 'partner_businesses', v_row.id,
    jsonb_build_object('access_status', p_access_status)
  );

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.set_partner_business_access(UUID, UUID, TEXT, JSONB) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.set_partner_business_access(UUID, UUID, TEXT, JSONB) TO authenticated;

-- C. Demande de retrait atomique et sécurisée (réservation du solde disponible)
CREATE OR REPLACE FUNCTION public.request_partner_payout(
  p_amount NUMERIC,
  p_method TEXT,
  p_details JSONB DEFAULT '{}'::jsonb,
  p_note TEXT DEFAULT NULL
)
RETURNS public.partner_payout_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_partner public.partners%ROWTYPE;
  v_wallet public.partner_wallets%ROWTYPE;
  v_payout public.partner_payout_requests%ROWTYPE;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Authentification requise.';
  END IF;

  SELECT * INTO v_partner FROM public.partners WHERE user_id = v_user_id LIMIT 1;
  IF v_partner.id IS NULL OR v_partner.status NOT IN ('approved', 'active') THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Compte partenaire non autorisé ou suspendu.';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Le montant du retrait doit être positif.';
  END IF;

  SELECT * INTO v_wallet FROM public.partner_wallets WHERE partner_id = v_partner.id FOR UPDATE;
  IF v_wallet.id IS NULL OR v_wallet.available_balance < p_amount THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Solde disponible insuffisant pour ce retrait.';
  END IF;

  UPDATE public.partner_wallets
  SET
    available_balance = available_balance - p_amount,
    pending_balance = pending_balance + p_amount,
    updated_at = now()
  WHERE id = v_wallet.id;

  INSERT INTO public.partner_payout_requests (
    partner_id, wallet_id, requested_amount, payout_method, payout_details, status, note
  )
  VALUES (
    v_partner.id, v_wallet.id, p_amount, p_method, COALESCE(p_details, '{}'::jsonb), 'pending', nullif(btrim(COALESCE(p_note, '')), '')
  )
  RETURNING * INTO v_payout;

  INSERT INTO public.partner_audit_logs (
    partner_id, actor_user_id, action, entity_type, entity_id, metadata
  )
  VALUES (
    v_partner.id, v_user_id, 'payout_requested', 'partner_payout_requests', v_payout.id,
    jsonb_build_object('amount', p_amount, 'method', p_method)
  );

  RETURN v_payout;
END;
$$;

REVOKE ALL ON FUNCTION public.request_partner_payout(NUMERIC, TEXT, JSONB, TEXT) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.request_partner_payout(NUMERIC, TEXT, JSONB, TEXT) TO authenticated;

-- D. Traitement administratif des retraits (super_admin uniquement)
CREATE OR REPLACE FUNCTION public.process_partner_payout_request(
  p_payout_id UUID,
  p_status TEXT,
  p_note TEXT DEFAULT NULL
)
RETURNS public.partner_payout_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payout public.partner_payout_requests%ROWTYPE;
  v_wallet public.partner_wallets%ROWTYPE;
  v_after NUMERIC(14,2);
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Action réservée au super administrateur.';
  END IF;

  IF p_status NOT IN ('approved', 'paid', 'rejected', 'cancelled') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Statut de retrait invalide.';
  END IF;

  SELECT * INTO v_payout FROM public.partner_payout_requests WHERE id = p_payout_id FOR UPDATE;
  IF v_payout.id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'Demande de retrait introuvable.';
  END IF;

  IF v_payout.status IN ('paid', 'rejected', 'cancelled') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Cette demande a déjà été clôturée.';
  END IF;

  SELECT * INTO v_wallet FROM public.partner_wallets WHERE partner_id = v_payout.partner_id FOR UPDATE;

  IF p_status = 'paid' THEN
    UPDATE public.partner_wallets
    SET
      pending_balance = GREATEST(0, pending_balance - v_payout.requested_amount),
      total_payouts = total_payouts + v_payout.requested_amount,
      updated_at = now()
    WHERE id = v_wallet.id
    RETURNING available_balance INTO v_after;

    INSERT INTO public.partner_transactions (
      partner_id, wallet_id, transaction_type, amount, balance_before, balance_after,
      reference_table, reference_id, note, created_by
    )
    VALUES (
      v_payout.partner_id, v_wallet.id, 'payout', -v_payout.requested_amount,
      v_wallet.available_balance, v_after, 'partner_payout_requests', v_payout.id,
      COALESCE(p_note, v_payout.note), auth.uid()
    );
  ELSIF p_status IN ('rejected', 'cancelled') THEN
    UPDATE public.partner_wallets
    SET
      pending_balance = GREATEST(0, pending_balance - v_payout.requested_amount),
      available_balance = available_balance + v_payout.requested_amount,
      updated_at = now()
    WHERE id = v_wallet.id;
  END IF;

  UPDATE public.partner_payout_requests
  SET
    status = p_status,
    note = COALESCE(nullif(btrim(COALESCE(p_note, '')), ''), note),
    processed_at = now(),
    processed_by = auth.uid(),
    updated_at = now()
  WHERE id = p_payout_id
  RETURNING * INTO v_payout;

  INSERT INTO public.partner_audit_logs (
    partner_id, actor_user_id, action, entity_type, entity_id, metadata
  )
  VALUES (
    v_payout.partner_id, auth.uid(), 'payout_' || p_status, 'partner_payout_requests', v_payout.id,
    jsonb_build_object('amount', v_payout.requested_amount, 'status', p_status)
  );

  RETURN v_payout;
END;
$$;

REVOKE ALL ON FUNCTION public.process_partner_payout_request(UUID, TEXT, TEXT) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.process_partner_payout_request(UUID, TEXT, TEXT) TO authenticated;

-- Neutraliser l'ancien trigger de débit double si on passe par la RPC
CREATE OR REPLACE FUNCTION public.sync_partner_wallet_on_payout_request()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Géré de manière atomique par process_partner_payout_request()
  RETURN NEW;
END;
$$;

-- E. Configuration des rôles d'un partenaire par le super_admin
CREATE OR REPLACE FUNCTION public.admin_set_partner_roles(
  p_partner_id UUID,
  p_roles TEXT[]
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role TEXT;
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Accès réservé au super administrateur.';
  END IF;

  FOREACH v_role IN ARRAY ARRAY['referrer', 'reseller', 'manager'] LOOP
    INSERT INTO public.partner_roles (partner_id, role_type, is_enabled, assigned_by)
    VALUES (p_partner_id, v_role, v_role = ANY(p_roles), auth.uid())
    ON CONFLICT (partner_id, role_type) DO UPDATE SET
      is_enabled = EXCLUDED.is_enabled,
      assigned_by = auth.uid(),
      updated_at = now();
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_partner_roles(UUID, TEXT[]) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.admin_set_partner_roles(UUID, TEXT[]) TO authenticated;

-- ---------------------------------------------------------------------------
-- 9. Politiques RLS strictes sur toutes les tables Partenaire
-- ---------------------------------------------------------------------------

ALTER TABLE public.partner_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_commission_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_owner_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_audit_logs ENABLE ROW LEVEL SECURITY;

-- partner_roles
DROP POLICY IF EXISTS "partner_roles_select" ON public.partner_roles;
CREATE POLICY "partner_roles_select" ON public.partner_roles
  FOR SELECT USING (
    public.is_super_admin()
    OR EXISTS (SELECT 1 FROM public.partners p WHERE p.id = partner_roles.partner_id AND p.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "partner_roles_admin" ON public.partner_roles;
CREATE POLICY "partner_roles_admin" ON public.partner_roles
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- partner_commission_rules (lisible par les partenaires, modifiable uniquement par super_admin)
DROP POLICY IF EXISTS "partner_commission_rules_select" ON public.partner_commission_rules;
CREATE POLICY "partner_commission_rules_select" ON public.partner_commission_rules
  FOR SELECT USING (auth.uid() IS NOT NULL);
DROP POLICY IF EXISTS "partner_commission_rules_admin" ON public.partner_commission_rules;
CREATE POLICY "partner_commission_rules_admin" ON public.partner_commission_rules
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- partner_businesses
DROP POLICY IF EXISTS "partner_businesses_select" ON public.partner_businesses;
CREATE POLICY "partner_businesses_select" ON public.partner_businesses
  FOR SELECT USING (
    public.is_super_admin()
    OR public.current_user_business_id() = partner_businesses.business_id
    OR EXISTS (SELECT 1 FROM public.partners p WHERE p.id = partner_businesses.partner_id AND p.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "partner_businesses_admin" ON public.partner_businesses;
CREATE POLICY "partner_businesses_admin" ON public.partner_businesses
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- business_owner_invitations (jamais le token_hash exposé aux autres, seuls créateur/admin/propriétaire)
DROP POLICY IF EXISTS "invitations_select" ON public.business_owner_invitations;
CREATE POLICY "invitations_select" ON public.business_owner_invitations
  FOR SELECT USING (
    public.is_super_admin()
    OR public.current_user_business_id() = business_owner_invitations.business_id
    OR EXISTS (SELECT 1 FROM public.partners p WHERE p.id = business_owner_invitations.invited_by_partner_id AND p.user_id = auth.uid())
  );

-- partner_leads
DROP POLICY IF EXISTS "partner_leads_access" ON public.partner_leads;
CREATE POLICY "partner_leads_access" ON public.partner_leads
  FOR ALL USING (
    public.is_super_admin()
    OR EXISTS (SELECT 1 FROM public.partners p WHERE p.id = partner_leads.partner_id AND p.user_id = auth.uid())
  )
  WITH CHECK (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.partners p
      WHERE p.id = partner_leads.partner_id AND p.user_id = auth.uid() AND p.status IN ('approved', 'active')
    )
  );

-- partner_sales
DROP POLICY IF EXISTS "partner_sales_select" ON public.partner_sales;
CREATE POLICY "partner_sales_select" ON public.partner_sales
  FOR SELECT USING (
    public.is_super_admin()
    OR EXISTS (SELECT 1 FROM public.partners p WHERE p.id = partner_sales.partner_id AND p.user_id = auth.uid())
  );
DROP POLICY IF EXISTS "partner_sales_admin" ON public.partner_sales;
CREATE POLICY "partner_sales_admin" ON public.partner_sales
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- partner_support_tickets
DROP POLICY IF EXISTS "partner_support_tickets_access" ON public.partner_support_tickets;
CREATE POLICY "partner_support_tickets_access" ON public.partner_support_tickets
  FOR ALL USING (
    public.is_super_admin()
    OR public.current_user_business_id() = partner_support_tickets.business_id
    OR EXISTS (SELECT 1 FROM public.partners p WHERE p.id = partner_support_tickets.partner_id AND p.user_id = auth.uid())
  )
  WITH CHECK (
    public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.partners p
      WHERE p.id = partner_support_tickets.partner_id AND p.user_id = auth.uid() AND p.status IN ('approved', 'active')
    )
  );

-- partner_audit_logs
DROP POLICY IF EXISTS "partner_audit_logs_select" ON public.partner_audit_logs;
CREATE POLICY "partner_audit_logs_select" ON public.partner_audit_logs
  FOR SELECT USING (
    public.is_super_admin()
    OR EXISTS (SELECT 1 FROM public.partners p WHERE p.id = partner_audit_logs.partner_id AND p.user_id = auth.uid())
  );

-- Durcir partner_payout_requests : le partenaire ne peut plus UPDATE/DELETE directement (tout passe par request_partner_payout / process_partner_payout_request)
DROP POLICY IF EXISTS "partner payouts manage" ON public.partner_payout_requests;
CREATE POLICY "partner payouts admin manage" ON public.partner_payout_requests
  FOR ALL USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());

-- Alignement des méthodes de retrait avec le profil partenaire / l'UI.
ALTER TABLE public.partner_payout_requests
  DROP CONSTRAINT IF EXISTS partner_payout_requests_payout_method_check;
ALTER TABLE public.partner_payout_requests
  ADD CONSTRAINT partner_payout_requests_payout_method_check
  CHECK (payout_method IN ('moncash', 'natcash', 'bank_transfer', 'cash', 'paypal', 'wise', 'mobile_money', 'other'));

-- Brancher le moteur de commission sur les paiements encaissés (le trigger
-- historique sur business_subscriptions restant volontairement neutre).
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
