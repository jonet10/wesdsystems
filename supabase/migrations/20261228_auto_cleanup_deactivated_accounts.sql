-- Auto-cleanup des comptes désactivés (business + partenaires)
-- Règle: après désactivation, suppression définitive après 90 jours.
-- Inclut les anciens comptes déjà désactivés (fallback sur updated_at/created_at).

-- 1) Horodatage de désactivation pour les businesses
ALTER TABLE public.businesses
  ADD COLUMN IF NOT EXISTS deactivated_at TIMESTAMPTZ;

-- Backfill conservateur pour les comptes déjà désactivés
UPDATE public.businesses
SET deactivated_at = COALESCE(created_at, now())
WHERE status IN ('inactive', 'suspended')
  AND deactivated_at IS NULL;

CREATE OR REPLACE FUNCTION public.set_business_deactivated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status IN ('inactive', 'suspended') AND (OLD.status IS DISTINCT FROM NEW.status) THEN
    NEW.deactivated_at := COALESCE(NEW.deactivated_at, now());
  ELSIF NEW.status = 'active' AND (OLD.status IS DISTINCT FROM NEW.status) THEN
    NEW.deactivated_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_business_deactivated_at ON public.businesses;
CREATE TRIGGER trg_set_business_deactivated_at
BEFORE UPDATE OF status ON public.businesses
FOR EACH ROW
EXECUTE FUNCTION public.set_business_deactivated_at();

-- 2) Fonction de nettoyage (dry-run par défaut)
CREATE OR REPLACE FUNCTION public.cleanup_inactive_accounts(
  p_days INTEGER DEFAULT 90,
  p_dry_run BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_cutoff TIMESTAMPTZ := now() - make_interval(days => GREATEST(p_days, 1));
  v_business_ids UUID[] := ARRAY[]::UUID[];
  v_partner_ids UUID[] := ARRAY[]::UUID[];
  v_auth_user_ids UUID[] := ARRAY[]::UUID[];
  v_deleted_businesses INTEGER := 0;
  v_deleted_partners INTEGER := 0;
  v_deleted_auth_users INTEGER := 0;
BEGIN
  -- Businesses désactivés depuis >= p_days (inclut anciens comptes)
  SELECT COALESCE(array_agg(b.id), ARRAY[]::UUID[])
  INTO v_business_ids
  FROM public.businesses b
  WHERE b.status IN ('inactive', 'suspended')
    AND COALESCE(b.deactivated_at, b.created_at, now()) <= v_cutoff
    -- ne jamais supprimer un business appartenant à un super_admin
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = b.owner_id
        AND COALESCE(p.role_normalized, p.role, '') = 'super_admin'
    );

  -- Candidats Auth à purger: owners + profils liés aux businesses ciblés
  SELECT COALESCE(array_agg(DISTINCT u.id), ARRAY[]::UUID[])
  INTO v_auth_user_ids
  FROM (
    SELECT b.owner_id AS id
    FROM public.businesses b
    WHERE b.id = ANY(v_business_ids) AND b.owner_id IS NOT NULL
    UNION
    SELECT p.id
    FROM public.profiles p
    WHERE p.business_id = ANY(v_business_ids)
  ) u
  WHERE u.id IS NOT NULL
    -- pas super_admin
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles p2
      WHERE p2.id = u.id AND COALESCE(p2.role_normalized, p2.role, '') = 'super_admin'
    )
    -- ne garde pas un user encore rattaché à un business non ciblé
    AND NOT EXISTS (
      SELECT 1 FROM public.profiles p3
      WHERE p3.id = u.id AND p3.business_id IS NOT NULL AND NOT (p3.business_id = ANY(v_business_ids))
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.businesses b2
      WHERE b2.owner_id = u.id AND NOT (b2.id = ANY(v_business_ids))
    );

  -- Partenaires inactifs depuis >= p_days (si table/colonnes existent)
  IF to_regclass('public.partners') IS NOT NULL THEN
    EXECUTE $q$
      SELECT COALESCE(array_agg(id), ARRAY[]::UUID[])
      FROM public.partners
      WHERE COALESCE(status, '') IN ('inactive', 'suspended', 'rejected', 'disabled')
        AND COALESCE(
          (to_jsonb(partners)->>'deactivated_at')::timestamptz,
          (to_jsonb(partners)->>'updated_at')::timestamptz,
          (to_jsonb(partners)->>'created_at')::timestamptz,
          now()
        ) <= $1
    $q$ INTO v_partner_ids USING v_cutoff;
  END IF;

  IF p_dry_run THEN
    RETURN jsonb_build_object(
      'dry_run', true,
      'cutoff', v_cutoff,
      'business_ids', v_business_ids,
      'partner_ids', v_partner_ids,
      'auth_user_ids', v_auth_user_ids,
      'business_count', COALESCE(array_length(v_business_ids, 1), 0),
      'partner_count', COALESCE(array_length(v_partner_ids, 1), 0),
      'auth_user_count', COALESCE(array_length(v_auth_user_ids, 1), 0)
    );
  END IF;

  -- Supprimer partenaires inactifs
  IF to_regclass('public.partners') IS NOT NULL AND COALESCE(array_length(v_partner_ids, 1), 0) > 0 THEN
    EXECUTE 'DELETE FROM public.partners WHERE id = ANY($1)' USING v_partner_ids;
    GET DIAGNOSTICS v_deleted_partners = ROW_COUNT;
  END IF;

  -- Supprimer businesses inactifs (les FK ON DELETE CASCADE nettoient les données liées)
  IF COALESCE(array_length(v_business_ids, 1), 0) > 0 THEN
    DELETE FROM public.businesses WHERE id = ANY(v_business_ids);
    GET DIAGNOSTICS v_deleted_businesses = ROW_COUNT;
  END IF;

  -- Purger les comptes Auth orphelins (uniquement ceux liés aux businesses supprimés)
  IF COALESCE(array_length(v_auth_user_ids, 1), 0) > 0 THEN
    DELETE FROM auth.users u WHERE u.id = ANY(v_auth_user_ids);
    GET DIAGNOSTICS v_deleted_auth_users = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object(
    'dry_run', false,
    'cutoff', v_cutoff,
    'business_ids', v_business_ids,
    'partner_ids', v_partner_ids,
    'auth_user_ids', v_auth_user_ids,
    'deleted_businesses', v_deleted_businesses,
    'deleted_partners', v_deleted_partners,
    'deleted_auth_users', v_deleted_auth_users
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.cleanup_inactive_accounts(INTEGER, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cleanup_inactive_accounts(INTEGER, BOOLEAN) TO service_role;

-- 3) Planification (à activer si pg_cron est disponible)
-- SELECT cron.schedule(
--   'cleanup-inactive-accounts-daily',
--   '0 3 * * *',
--   $$SELECT public.cleanup_inactive_accounts(90, false);$$
-- );
