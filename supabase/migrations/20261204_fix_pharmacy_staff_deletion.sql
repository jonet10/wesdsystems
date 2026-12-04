-- ════════════════════════════════════════════════════════════════════════════
-- Migration 20261204: reliable pharmacy staff deletion
--
-- The previous delete_pharmacy_staff_member() tried to DELETE the profile
-- first. Pharmacy tables reference public.profiles(id) without ON DELETE
-- actions (created_by, opened_by, etc.), so as soon as a staff member had any
-- sale/register history the DELETE raised a FK error, the exception handler
-- returned success = false, and the anonymisation block was never executed.
-- The client then fell back to update_pharmacy_staff_member(is_active=false),
-- which made the account appear as "Désactivé" on other devices.
--
-- This version performs a logical deletion first (always possible), bans the
-- auth user, and only then tries the physical profile deletion. Staff with
-- historical records stay anonymised but can no longer be listed or sign in.
-- ════════════════════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.delete_pharmacy_staff_member(
  p_user_id     UUID,
  p_business_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, pg_catalog, extensions
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF NOT public.can_manage_pharmacy_staff(p_business_id) THEN
    RETURN jsonb_build_object('success', false, 'error', 'Non autorisé.');
  END IF;

  SELECT *
  INTO v_profile
  FROM public.profiles
  WHERE id = p_user_id
    AND business_id = p_business_id;

  -- Already deleted (or never existed in this business): deletion is idempotent.
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', true, 'already_deleted', true);
  END IF;

  IF COALESCE(v_profile.role, '') NOT LIKE 'pharmacy_%'
     AND COALESCE(v_profile.role_normalized, '') NOT LIKE 'pharmacy_%' THEN
    RETURN jsonb_build_object('success', false, 'error', 'Cet utilisateur n''est pas un employé de pharmacie.');
  END IF;

  -- Logical deletion: this cannot fail because of historical FK references.
  UPDATE public.profiles
  SET
    is_active = false,
    role = 'deleted',
    role_normalized = 'deleted',
    username = 'supprime_' || substr(md5(random()::text), 1, 8),
    full_name = 'Compte supprimé'
  WHERE id = p_user_id
    AND business_id = p_business_id;

  -- Block the auth account even when the profile must be kept for history.
  BEGIN
    UPDATE auth.users
    SET banned_until = now() + interval '100 years',
        updated_at = now()
    WHERE id = p_user_id;
  EXCEPTION WHEN OTHERS THEN
    -- The profile is already disabled; never fail the whole deletion because
    -- of an auth-schema constraint.
    NULL;
  END;

  -- Best effort: remove the physical profile when no historical row references it.
  BEGIN
    DELETE FROM public.profiles
    WHERE id = p_user_id
      AND business_id = p_business_id;
  EXCEPTION WHEN OTHERS THEN
    -- Expected for staff with past sales, registers, etc. Keep the anonymised profile.
    NULL;
  END;

  BEGIN
    DELETE FROM auth.users WHERE id = p_user_id;
  EXCEPTION WHEN OTHERS THEN
    -- Historical data can still reference the auth user; the ban above is enough.
    NULL;
  END;

  RETURN jsonb_build_object('success', true, 'deleted', true);
EXCEPTION
  WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;

GRANT EXECUTE ON FUNCTION public.delete_pharmacy_staff_member(UUID, UUID) TO authenticated;

-- Hide previously deleted accounts from every device. These rows were left
-- visible by the old RPC because they only had is_active = false.
UPDATE public.profiles
SET
  role = 'deleted',
  role_normalized = 'deleted'
WHERE business_id IS NOT NULL
  AND is_active = false
  AND (
    username LIKE 'supprime\_%' ESCAPE '\'
    OR username LIKE 'supprime.%'
    OR full_name = 'Compte supprimé'
  )
  AND (
    role LIKE 'pharmacy_%'
    OR role_normalized LIKE 'pharmacy_%'
  );
