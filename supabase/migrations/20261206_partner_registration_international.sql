-- ============================================================================
-- WESD SYSTEMS: INTERNATIONAL PARTNER REGISTRATION
-- Allows partners to register from any country (not only Haiti), stores the
-- country/region, and keeps MonCash/NatCash as Haiti-only payout options.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Country / region columns
-- ---------------------------------------------------------------------------
ALTER TABLE public.partners
  ADD COLUMN IF NOT EXISTS country_code TEXT,
  ADD COLUMN IF NOT EXISTS country_name TEXT,
  ADD COLUMN IF NOT EXISTS region TEXT;

CREATE INDEX IF NOT EXISTS idx_partners_country_code
  ON public.partners (country_code);

-- Backfill historical partners (before this migration everyone was Haitian).
UPDATE public.partners
SET
  country_code = COALESCE(country_code, 'HT'),
  country_name = COALESCE(country_name, 'Haïti'),
  region = COALESCE(region, department)
WHERE country_code IS NULL
   OR country_name IS NULL
   OR region IS NULL;

-- ---------------------------------------------------------------------------
-- 2. International payout methods on the partner profile
-- ---------------------------------------------------------------------------
ALTER TABLE public.partners
  DROP CONSTRAINT IF EXISTS partners_payout_method_check;

ALTER TABLE public.partners
  ADD CONSTRAINT partners_payout_method_check
  CHECK (
    payout_method IS NULL
    OR payout_method IN (
      'moncash',
      'natcash',
      'bank_transfer',
      'cash',
      'paypal',
      'wise',
      'mobile_money',
      'other'
    )
  );

-- ---------------------------------------------------------------------------
-- 3. submit_partner_application: accept any country + free-form region
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_partner_application(p_payload JSONB)
RETURNS public.partners
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id UUID := auth.uid();
  v_existing public.partners;
  v_code TEXT;
  v_full_name TEXT := btrim(coalesce(p_payload->>'nom_complet', p_payload->>'full_name', ''));
  v_email TEXT := nullif(btrim(coalesce(p_payload->>'email', '')), '');
  v_phone TEXT := nullif(btrim(coalesce(p_payload->>'telephone', p_payload->>'phone', '')), '');
  v_whatsapp TEXT := nullif(btrim(coalesce(p_payload->>'whatsapp', p_payload->>'whatsapp_number', '')), '');
  v_country_code TEXT := upper(nullif(btrim(coalesce(
    p_payload->>'pays',
    p_payload->>'country_code',
    p_payload->>'country',
    ''
  )), ''));
  v_country_name TEXT := nullif(btrim(coalesce(
    p_payload->>'country_name',
    p_payload->>'pays_nom',
    ''
  )), '');
  v_city TEXT := nullif(btrim(coalesce(p_payload->>'ville', p_payload->>'city', '')), '');
  v_region TEXT := nullif(btrim(coalesce(
    p_payload->>'region',
    p_payload->>'departement',
    p_payload->>'department',
    p_payload->>'state',
    p_payload->>'province',
    ''
  )), '');
  v_department TEXT := nullif(btrim(coalesce(p_payload->>'departement', p_payload->>'department', '')), '');
  v_partner_type TEXT := nullif(btrim(coalesce(p_payload->>'type_partenaire', p_payload->>'partner_type', '')), '');
  v_facebook TEXT := nullif(btrim(coalesce(p_payload->>'facebook', p_payload->>'facebook_url', '')), '');
  v_instagram TEXT := nullif(btrim(coalesce(p_payload->>'instagram', p_payload->>'instagram_url', '')), '');
  v_tiktok TEXT := nullif(btrim(coalesce(p_payload->>'tiktok', p_payload->>'tiktok_url', '')), '');
  v_youtube TEXT := nullif(btrim(coalesce(p_payload->>'youtube', p_payload->>'youtube_url', '')), '');
  v_website TEXT := nullif(btrim(coalesce(p_payload->>'site_web', p_payload->>'website_url', '')), '');
  v_moncash TEXT := nullif(btrim(coalesce(p_payload->>'moncash', p_payload->>'moncash_number', '')), '');
  v_natcash TEXT := nullif(btrim(coalesce(p_payload->>'natcash', p_payload->>'natcash_number', '')), '');
  v_bank_account JSONB := coalesce(p_payload->'compte_bancaire', p_payload->'bank_account', '{}'::jsonb);
  v_notes TEXT := nullif(btrim(coalesce(p_payload->>'notes', '')), '');
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED' USING MESSAGE = 'Vous devez être connecté pour soumettre une demande de partenariat.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.partners p
    WHERE p.user_id = v_user_id
      AND p.status IN ('pending', 'approved', 'suspended')
  ) THEN
    RAISE EXCEPTION 'DUPLICATE_PARTNER_APPLICATION' USING MESSAGE = 'Vous avez déjà une demande de partenariat en cours.';
  END IF;

  -- Default to Haiti for backwards compatibility with older clients.
  IF v_country_code IS NULL THEN
    v_country_code := 'HT';
  END IF;

  IF v_country_code !~ '^[A-Z]{2}$' THEN
    RAISE EXCEPTION 'INVALID_PARTNER_APPLICATION' USING MESSAGE = 'Le code pays est invalide.';
  END IF;

  IF v_country_name IS NULL THEN
    SELECT c.country_name
    INTO v_country_name
    FROM public.countries c
    WHERE c.country_code = v_country_code
    LIMIT 1;
  END IF;

  IF v_country_name IS NULL THEN
    v_country_name := v_country_code;
  END IF;

  IF v_region IS NULL THEN
    v_region := v_department;
  END IF;

  IF v_full_name = '' OR v_email IS NULL OR v_phone IS NULL OR v_city IS NULL
     OR v_region IS NULL OR v_partner_type IS NULL THEN
    RAISE EXCEPTION 'INVALID_PARTNER_APPLICATION' USING MESSAGE = 'Certains champs obligatoires sont manquants.';
  END IF;

  -- MonCash / NatCash only make sense in Haiti.
  IF v_country_code <> 'HT' THEN
    v_moncash := NULL;
    v_natcash := NULL;
  END IF;

  v_code := public.generate_partner_code(v_full_name);

  INSERT INTO public.partners (
    user_id,
    display_name,
    full_name,
    email,
    phone,
    whatsapp_number,
    country_code,
    country_name,
    region,
    city,
    department,
    partner_type,
    facebook_url,
    instagram_url,
    tiktok_url,
    youtube_url,
    website_url,
    moncash_number,
    natcash_number,
    bank_account,
    notes,
    status,
    partner_level,
    referral_code,
    referral_url,
    application_source
  )
  VALUES (
    v_user_id,
    v_full_name,
    v_full_name,
    v_email,
    v_phone,
    v_whatsapp,
    v_country_code,
    v_country_name,
    v_region,
    v_city,
    coalesce(v_department, v_region),
    v_partner_type,
    v_facebook,
    v_instagram,
    v_tiktok,
    v_youtube,
    v_website,
    v_moncash,
    v_natcash,
    v_bank_account,
    v_notes,
    'pending',
    'affiliate',
    v_code,
    NULL,
    'partner_registration'
  )
  RETURNING * INTO v_existing;

  RETURN v_existing;
END;
$$;

GRANT EXECUTE ON FUNCTION public.submit_partner_application(JSONB) TO authenticated;
