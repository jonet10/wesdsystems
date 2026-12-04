-- ============================================================================
-- Migration: School module hardening
-- Date: 2026-12-04
--
-- Fixes schema objects that were referenced by the application but missing
-- from some environments, plus the password-reset RPC used by the school
-- "Utilisateurs" page.
--
-- This file is idempotent: it can be run several times safely.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Missing columns (migrations 20260706 / 20260712 never applied everywhere)
-- ----------------------------------------------------------------------------
ALTER TABLE public.school_configurations
  ADD COLUMN IF NOT EXISTS document_engine_settings JSONB DEFAULT '{}'::jsonb;

ALTER TABLE public.school_exams
  ADD COLUMN IF NOT EXISTS is_locked BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;

ALTER TABLE public.school_attendance
  ADD COLUMN IF NOT EXISTS arrival_time TIME,
  ADD COLUMN IF NOT EXISTS recorded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS remarks TEXT;

-- ----------------------------------------------------------------------------
-- 2. Report card visual builder table (migration 20260704 missing everywhere)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.school_report_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  layout_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_default BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_school_report_templates_business_id
  ON public.school_report_templates(business_id);

ALTER TABLE public.school_report_templates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS select_school_report_templates ON public.school_report_templates;
CREATE POLICY select_school_report_templates ON public.school_report_templates
  FOR SELECT
  USING (
    public.is_super_admin()
    OR business_id = public.current_user_business_id()
  );

DROP POLICY IF EXISTS insert_school_report_templates ON public.school_report_templates;
CREATE POLICY insert_school_report_templates ON public.school_report_templates
  FOR INSERT
  WITH CHECK (
    public.is_super_admin()
    OR (
      business_id = public.current_user_business_id()
      AND EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND role_normalized IN ('salon_admin', 'school_admin', 'super_admin')
      )
    )
  );

DROP POLICY IF EXISTS update_school_report_templates ON public.school_report_templates;
CREATE POLICY update_school_report_templates ON public.school_report_templates
  FOR UPDATE
  USING (
    public.is_super_admin()
    OR (
      business_id = public.current_user_business_id()
      AND EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND role_normalized IN ('salon_admin', 'school_admin', 'super_admin')
      )
    )
  );

DROP POLICY IF EXISTS delete_school_report_templates ON public.school_report_templates;
CREATE POLICY delete_school_report_templates ON public.school_report_templates
  FOR DELETE
  USING (
    public.is_super_admin()
    OR (
      business_id = public.current_user_business_id()
      AND EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid()
          AND role_normalized IN ('salon_admin', 'school_admin', 'super_admin')
      )
    )
  );

CREATE OR REPLACE FUNCTION public.set_school_report_templates_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS update_school_report_templates_updated_at
  ON public.school_report_templates;
CREATE TRIGGER update_school_report_templates_updated_at
  BEFORE UPDATE ON public.school_report_templates
  FOR EACH ROW
  EXECUTE FUNCTION public.set_school_report_templates_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Restore reset_user_password RPC (used by /school/staff)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reset_user_password(
  p_user_id UUID,
  p_password TEXT
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog, extensions
AS $$
DECLARE
  v_caller_role TEXT;
  v_caller_business_id UUID;
  v_target_business_id UUID;
BEGIN
  SELECT role_normalized, business_id
  INTO v_caller_role, v_caller_business_id
  FROM public.profiles
  WHERE id = auth.uid();

  SELECT business_id
  INTO v_target_business_id
  FROM public.profiles
  WHERE id = p_user_id;

  IF v_caller_role IS DISTINCT FROM 'super_admin' AND (
    v_caller_business_id IS NULL
    OR v_target_business_id IS NULL
    OR v_caller_business_id <> v_target_business_id
    OR v_caller_role NOT IN ('school_admin', 'salon_admin')
  ) THEN
    RAISE EXCEPTION 'Unauthorized: Only school admins of this business can reset user passwords.';
  END IF;

  UPDATE auth.users
  SET encrypted_password = crypt(p_password, gen_salt('bf', 10)),
      updated_at = now()
  WHERE id = p_user_id;

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.reset_user_password(UUID, TEXT) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Remove debug RPCs that exposed auth.users password hashes
-- ----------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.dump_auth_user(UUID);
DROP FUNCTION IF EXISTS public.get_function_def(TEXT);

-- ----------------------------------------------------------------------------
-- 5. Ask PostgREST to refresh its schema cache
-- ----------------------------------------------------------------------------
NOTIFY pgrst, 'reload schema';
