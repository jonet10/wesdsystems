-- ============================================================================
-- WESD SYSTEMS — FIX INSCRIPTION PARTENAIRE (RÔLE 'partner' SANS SALON FACTICE)
-- Date: 2026-12-15
-- ============================================================================

-- 1. Mettre à jour handle_new_user() pour respecter role = 'partner'
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_business_id UUID;
  v_business_type TEXT;
  v_plan_key TEXT;
  v_plan_id UUID;
  v_requested_role TEXT;
BEGIN
  v_requested_role := lower(NULLIF(BTRIM(COALESCE(
    NEW.raw_user_meta_data->>'role',
    NEW.raw_user_meta_data->>'role_normalized',
    ''
  )), ''));

  -- Cas 1 : Inscription d'un Partenaire (ne pas créer de salon/entreprise factice)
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
      full_name = COALESCE(EXCLUDED.full_name, profiles.full_name),
      role = CASE WHEN profiles.role = 'super_admin' THEN 'super_admin' ELSE 'partner' END,
      role_normalized = CASE WHEN profiles.role = 'super_admin' THEN profiles.role_normalized ELSE 'partner' END;

    RETURN NEW;
  END IF;

  -- Cas 2 : Inscription d'une entreprise cliente standard
  v_business_type := NULLIF(BTRIM(COALESCE(NEW.raw_user_meta_data->>'business_type', '')), '');
  v_plan_key := COALESCE(
    NULLIF(BTRIM(NEW.raw_user_meta_data->>'plan', ''), ''),
    'pro'
  );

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
    business_type = COALESCE(EXCLUDED.business_type, profiles.business_type),
    role = 'salon_admin';

  INSERT INTO public.salon_branches (business_id, name, is_active)
  VALUES (v_business_id, 'Branche principale', true)
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

-- 2. Trigger de sécurité sur public.partners : garantir role = 'partner' dans profiles
CREATE OR REPLACE FUNCTION public.sync_partner_profile_role()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.user_id IS NOT NULL THEN
    UPDATE public.profiles
    SET
      role = CASE WHEN role = 'super_admin' THEN role ELSE 'partner' END,
      role_normalized = CASE WHEN role = 'super_admin' THEN role_normalized ELSE 'partner' END
    WHERE id = NEW.user_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_partner_profile_role ON public.partners;
CREATE TRIGGER trg_sync_partner_profile_role
  AFTER INSERT ON public.partners
  FOR EACH ROW EXECUTE FUNCTION public.sync_partner_profile_role();

-- 3. Réparer les comptes partenaires existants marqués par erreur en 'salon_admin'
UPDATE public.profiles pr
SET
  role = 'partner',
  role_normalized = 'partner',
  business_id = CASE
    WHEN EXISTS (
      SELECT 1 FROM public.businesses b
      WHERE b.id = pr.business_id AND b.name = 'Mon entreprise'
    ) THEN NULL
    ELSE pr.business_id
  END
FROM public.partners pa
WHERE pa.user_id = pr.id
  AND pr.role IS DISTINCT FROM 'super_admin'
  AND pr.role IS DISTINCT FROM 'partner';
