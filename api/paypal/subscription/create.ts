import { apiSupabase } from "../../supabase.js";
import { json } from "../../pending-tabs/shared.js";
import {
  createPayPalOrder,
  getPayPalPlanPrices,
  isPayPalEnabled,
} from "../service.js";

const PUBLIC_URL = process.env.PUBLIC_URL
  || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null)
  || "https://wesdsystems.store";

const roundUsd = (value: number) => Math.round(value * 100) / 100;

/**
 * POST /api/paypal/subscription/create
 *
 * Starts a PayPal checkout for a subscription. PayPal does not support the
 * Haitian gourde, so the amount is the USD price the super admin defined for
 * this plan (Paramètres → PayPal), multiplied by the selected duration.
 */
export default async function handler(req: any, res: any) {
  try {
    if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });

    const body = req.body || {};
    const businessId = String(body.business_id || body.businessId || "");
    const planId = String(body.plan_id || body.planId || "");
    const businessName = String(body.business_name || body.businessName || "");
    const planName = String(body.plan_name || body.planName || "abonnement");
    const paymentId = body.payment_id ? String(body.payment_id) : null;
    const billingCycle = String(body.billing_cycle || "monthly");
    const durationMonths = Math.max(1, Math.min(12, Number(body.duration_months || 1)));

    if (!businessId) return json(res, 400, { error: "business_id requis" });
    if (!planId) return json(res, 400, { error: "plan_id requis" });

    if (!(await isPayPalEnabled())) {
      return json(res, 400, { error: "PayPal est actuellement désactivé sur la plateforme." });
    }

    const planPrices = await getPayPalPlanPrices();
    const monthlyUsd = planPrices[planId];
    if (!monthlyUsd) {
      return json(res, 400, {
        error:
          "Aucun prix USD configuré pour ce plan. Le super admin doit le définir dans Paramètres → PayPal.",
      });
    }

    const amount = roundUsd(monthlyUsd * durationMonths);
    if (!(amount > 0)) {
      return json(res, 400, { error: "Le montant doit être supérieur à 0" });
    }

    const { data: plan, error: planError } = await apiSupabase
      .from("subscription_plans")
      .select("id, name")
      .eq("id", planId)
      .maybeSingle();
    if (planError) throw new Error(planError.message);

    const orderId = `ppal_${businessId.replace(/-/g, "").slice(0, 12)}_${Date.now()}`;

    // Track the payment in subscription_payments (same record MonCash uses).
    let subscriptionPaymentId = paymentId;
    if (!subscriptionPaymentId) {
      const { data: spId, error: spError } = await apiSupabase.rpc("create_subscription_payment", {
        p_business_id: businessId,
        p_plan_id: planId,
        p_amount: amount,
        p_currency_code: "USD",
        p_payment_method: "paypal",
        p_transaction_reference: orderId,
        p_status: "pending",
      });
      if (spError) throw new Error(spError.message);
      subscriptionPaymentId = spId;
    }

    // ── Create the PayPal order ────────────────────────────────────────────
    let order;
    try {
      order = await createPayPalOrder({
        amount,
        currency: "USD",
        orderId,
        description: `${planName} · ${durationMonths} mois${businessName ? ` · ${businessName}` : ""}`,
        returnUrl: `${PUBLIC_URL}/api/paypal/subscription/capture?order_id=${encodeURIComponent(orderId)}`,
        cancelUrl: `${PUBLIC_URL}/paypal/confirmation?status=cancelled&order_id=${encodeURIComponent(orderId)}`,
      });
    } catch (error: any) {
      if (subscriptionPaymentId) {
        await apiSupabase.rpc("update_subscription_payment", {
          p_id: subscriptionPaymentId,
          p_status: "failed",
        });
      }
      throw new Error(error?.message || "Impossible de créer le paiement PayPal.");
    }

    if (subscriptionPaymentId) {
      await apiSupabase.rpc("update_subscription_payment", {
        p_id: subscriptionPaymentId,
        p_transaction_reference: order.id,
        p_status: "pending_verification",
      });
    }

    const { error: insertError } = await apiSupabase.rpc("create_moncash_subscription_payment", {
      p_business_id: businessId,
      p_plan_id: planId,
      p_subscription_payment_id: subscriptionPaymentId,
      p_billing_cycle: billingCycle,
      p_duration_months: durationMonths,
      p_payment_provider: "paypal",
      p_amount: amount,
      p_currency_code: "USD",
      p_order_id: orderId,
      p_status: "redirected",
      p_redirect_url: order.approveUrl,
      p_gateway_payload: {
        provider: "paypal",
        paypal_order_id: order.id,
        business_name: businessName,
        plan_name: plan?.name || planName,
        billing_cycle: billingCycle,
        duration_months: durationMonths,
        monthly_usd: monthlyUsd,
      },
    });
    if (insertError) throw new Error(insertError.message);

    return json(res, 200, {
      data: {
        payment_id: subscriptionPaymentId,
        order_id: orderId,
        paypal_order_id: order.id,
        approve_url: order.approveUrl,
        amount,
        currency_code: "USD",
        duration_months: durationMonths,
      },
    });
  } catch (error: any) {
    console.error("[PayPal Create] Error:", error);
    return json(res, 500, { error: error?.message || "Impossible de créer le paiement PayPal" });
  }
}
