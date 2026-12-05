-- ============================================================================
-- Allow the server (service role) to drive the subscription payment RPCs
-- ============================================================================
-- Background: since 20260923 those three RPCs reject any caller whose
-- `current_user_business_id()` differs from p_business_id, unless the caller
-- is a super admin. A server-side call (Vercel API routes using the service
-- role key) has no auth.uid(), so it always hit "Accès non autorisé": the
-- MonCash checkout creation/activation flow — and now the PayPal one — could
-- never complete from the backend.
--
-- The fix keeps the tenant check for browser callers and additionally
-- trusts the PostgreSQL role `service_role`, which can only be assumed with
-- the server-side key (never exposed to the browser). Anonymous callers are
-- still rejected exactly as before.
--
-- Idempotent: safe to run multiple times.

CREATE OR REPLACE FUNCTION public.create_subscription_payment(
  p_business_id UUID,
  p_plan_id UUID,
  p_amount NUMERIC,
  p_currency_code VARCHAR DEFAULT 'HTG',
  p_payment_method VARCHAR DEFAULT 'moncash',
  p_transaction_reference TEXT DEFAULT '',
  p_status VARCHAR DEFAULT 'pending'
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF p_business_id IS DISTINCT FROM public.current_user_business_id()
     AND NOT public.is_super_admin()
     AND current_user <> 'service_role' THEN
    RAISE EXCEPTION 'Accès non autorisé' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.subscription_payments (
    business_id,
    plan_id,
    amount,
    currency_code,
    payment_method,
    transaction_reference,
    status
  ) VALUES (
    p_business_id,
    p_plan_id,
    p_amount,
    p_currency_code,
    p_payment_method,
    p_transaction_reference,
    p_status
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;;

REVOKE EXECUTE ON FUNCTION public.create_subscription_payment(UUID, UUID, NUMERIC, VARCHAR, VARCHAR, TEXT, VARCHAR) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_subscription_payment(UUID, UUID, NUMERIC, VARCHAR, VARCHAR, TEXT, VARCHAR) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.create_moncash_subscription_payment(
  p_business_id UUID,
  p_plan_id UUID,
  p_subscription_payment_id UUID DEFAULT NULL,
  p_billing_cycle VARCHAR DEFAULT 'monthly',
  p_duration_months INT DEFAULT 1,
  p_payment_provider VARCHAR DEFAULT 'moncash',
  p_amount NUMERIC DEFAULT 0,
  p_currency_code VARCHAR DEFAULT 'HTG',
  p_order_id TEXT DEFAULT '',
  p_status VARCHAR DEFAULT 'redirected',
  p_redirect_url TEXT DEFAULT NULL,
  p_gateway_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_id UUID;
BEGIN
  IF p_business_id IS DISTINCT FROM public.current_user_business_id()
     AND NOT public.is_super_admin()
     AND current_user <> 'service_role' THEN
    RAISE EXCEPTION 'Accès non autorisé' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.moncash_subscription_payments (
    business_id,
    plan_id,
    subscription_payment_id,
    billing_cycle,
    duration_months,
    payment_provider,
    amount,
    currency_code,
    order_id,
    status,
    redirect_url,
    gateway_payload
  ) VALUES (
    p_business_id,
    p_plan_id,
    p_subscription_payment_id,
    p_billing_cycle,
    p_duration_months,
    p_payment_provider,
    p_amount,
    p_currency_code,
    p_order_id,
    p_status,
    p_redirect_url,
    p_gateway_payload
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;;

REVOKE EXECUTE ON FUNCTION public.create_moncash_subscription_payment(UUID, UUID, UUID, VARCHAR, INT, VARCHAR, NUMERIC, VARCHAR, TEXT, VARCHAR, TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_moncash_subscription_payment(UUID, UUID, UUID, VARCHAR, INT, VARCHAR, NUMERIC, VARCHAR, TEXT, VARCHAR, TEXT, JSONB) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.extend_or_create_subscription(
  p_business_id UUID,
  p_plan_id UUID,
  p_duration_months INTEGER DEFAULT 1,
  p_amount NUMERIC DEFAULT 0,
  p_currency_code VARCHAR DEFAULT 'HTG',
  p_billing_cycle VARCHAR DEFAULT 'monthly',
  p_order_id TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_subscription_id UUID;
  v_end_date DATE;
  v_today DATE := CURRENT_DATE;
  v_existing_status TEXT;
  v_existing_end_date DATE;
BEGIN
  IF p_business_id IS DISTINCT FROM public.current_user_business_id()
     AND NOT public.is_super_admin()
     AND current_user <> 'service_role' THEN
    RAISE EXCEPTION 'Accès non autorisé' USING ERRCODE = '42501';
  END IF;

  -- Lock the existing subscription row (if any) so concurrent calls see
  -- the updated end_date after the first call commits.
  SELECT id, status, end_date
  INTO v_subscription_id, v_existing_status, v_existing_end_date
  FROM public.business_subscriptions
  WHERE business_id = p_business_id
  ORDER BY created_at DESC
  LIMIT 1
  FOR UPDATE;

  -- Compute the new end_date
  IF v_subscription_id IS NOT NULL AND v_existing_status = 'active' AND v_existing_end_date IS NOT NULL AND v_existing_end_date >= v_today THEN
    v_end_date := v_existing_end_date + (p_duration_months || ' months')::INTERVAL;
  ELSE
    v_end_date := v_today + (p_duration_months || ' months')::INTERVAL;
  END IF;

  IF v_subscription_id IS NOT NULL THEN
    UPDATE public.business_subscriptions
    SET
      plan_id = p_plan_id,
      start_date = v_today,
      end_date = v_end_date,
      status = 'active',
      billing_cycle = p_billing_cycle,
      auto_renew = true,
      price_snapshot = p_amount,
      currency_code = p_currency_code,
      notes = COALESCE(p_notes, notes),
      updated_at = now()
    WHERE id = v_subscription_id;
  ELSE
    INSERT INTO public.business_subscriptions (
      business_id, plan_id, start_date, end_date, status,
      billing_cycle, auto_renew, price_snapshot, currency_code, notes
    ) VALUES (
      p_business_id, p_plan_id, v_today, v_end_date, 'active',
      p_billing_cycle, true, p_amount, p_currency_code, p_notes
    )
    RETURNING id INTO v_subscription_id;
  END IF;

  UPDATE public.businesses
  SET plan_id = p_plan_id, status = 'active'
  WHERE id = p_business_id;

  RETURN jsonb_build_object('success', true, 'subscription_id', v_subscription_id, 'end_date', v_end_date::TEXT);
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('success', false, 'error', 'Un abonnement actif existe déjà pour cet établissement');
  WHEN OTHERS THEN
    RETURN jsonb_build_object('success', false, 'error', SQLERRM);
END;
$$;;

REVOKE EXECUTE ON FUNCTION public.extend_or_create_subscription(UUID, UUID, INTEGER, NUMERIC, VARCHAR, VARCHAR, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.extend_or_create_subscription(UUID, UUID, INTEGER, NUMERIC, VARCHAR, VARCHAR, TEXT, TEXT) TO authenticated, service_role;
