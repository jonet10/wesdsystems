import { apiSupabase } from "../../supabase.js";
import { json } from "../../pending-tabs/shared.js";
import { capturePayPalOrder } from "../service.js";
import { recordPartnerCommissionSafely } from "../../partnerCommission.js";

const PUBLIC_URL = process.env.PUBLIC_URL
  || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null)
  || "https://wesdsystems.store";

type PaymentRecord = {
  id: string;
  business_id: string;
  subscription_id: string | null;
  plan_id: string | null;
  billing_cycle: string | null;
  duration_months: number | null;
  amount: number;
  currency_code: string | null;
  order_id: string;
  transaction_id: string | null;
  status: string;
  gateway_payload: any;
  notes: string | null;
};

const findPaymentRecord = async (orderId: string): Promise<PaymentRecord | null> => {
  const { data, error } = await apiSupabase
    .from("moncash_subscription_payments")
    .select(
      "id, business_id, subscription_id, plan_id, billing_cycle, duration_months, amount, currency_code, order_id, transaction_id, status, gateway_payload, notes"
    )
    .eq("order_id", orderId)
    .eq("payment_provider", "paypal")
    .maybeSingle();

  if (error) throw new Error(error.message);
  return (data as PaymentRecord | null) ?? null;
};

const upsertSubscriptionActivation = async (payment: PaymentRecord): Promise<string> => {
  const durationMonths = Math.max(
    1,
    Math.min(12, Number(payment.gateway_payload?.duration_months || payment.duration_months || 1))
  );
  const notes = `PayPal ${payment.order_id} · ${durationMonths} mois`;

  const { data, error } = await apiSupabase.rpc("extend_or_create_subscription", {
    p_business_id: payment.business_id,
    p_plan_id: payment.plan_id,
    p_duration_months: durationMonths,
    p_amount: Number(payment.amount || 0),
    p_currency_code: payment.currency_code || "USD",
    p_billing_cycle: payment.billing_cycle || "monthly",
    p_order_id: payment.order_id || null,
    p_notes: notes,
  });

  if (error) throw new Error(error.message);
  if (!data?.success) throw new Error(data?.error || "Échec de l'activation de l'abonnement");

  return data.subscription_id;
};

const redirectToConfirmation = (
  res: any,
  status: "success" | "failed" | "cancelled",
  params: Record<string, string | null | undefined> = {}
) => {
  const url = new URL(`${PUBLIC_URL}/paypal/confirmation`);
  url.searchParams.set("status", status);
  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, String(value));
  }
  return res.redirect(302, url.toString());
};

/**
 * GET /api/paypal/subscription/capture
 *
 * PayPal redirects the buyer here after approval. We capture the order,
 * verify the amount, atomically claim the payment row, activate the
 * subscription and notify the super admin. Safe to call twice.
 */
export default async function handler(req: any, res: any) {
  try {
    if (req.method !== "GET" && req.method !== "POST") {
      return json(res, 405, { error: "Method not allowed" });
    }

    const payload = req.method === "GET" ? req.query : req.body;
    const orderId = String(payload?.order_id || payload?.custom_id || "").trim();
    const payerCancelled = String(payload?.cancel || "").toLowerCase() === "true";

    if (!orderId) {
      return json(res, 400, { error: "order_id requis" });
    }

    const payment = await findPaymentRecord(orderId);
    if (!payment) {
      console.error(`[PayPal Capture] Payment record not found for order ${orderId}`);
      return redirectToConfirmation(res, "failed", { order_id: orderId });
    }

    if (payerCancelled) {
      if (payment.status !== "successful") {
        await apiSupabase
          .from("moncash_subscription_payments")
          .update({ status: "cancelled" })
          .eq("id", payment.id)
          .in("status", ["redirected", "pending"]);
      }
      return redirectToConfirmation(res, "cancelled", { order_id: orderId });
    }

    // Idempotent: an already confirmed payment just lands on the success page.
    if (payment.status === "successful") {
      await recordPartnerCommissionSafely({
        businessId: payment.business_id,
        subscriptionId,
        paymentReference: capture.captureId || capture.paypalOrderId || payment.order_id,
        amount: Number(payment.amount || 0),
        currencyCode: payment.currency_code || "USD",
        triggerEvent: payment.subscription_id ? "renewal" : "initial_payment",
        paymentId: payment.id,
      });

      return redirectToConfirmation(res, "success", {
        order_id: orderId,
        reference: payment.transaction_id,
      });
    }

    const paypalOrderId = String(
      payment.gateway_payload?.paypal_order_id || payment.transaction_id || ""
    );
    if (!paypalOrderId) {
      console.error(`[PayPal Capture] Missing PayPal order id for ${orderId}`);
      return redirectToConfirmation(res, "failed", { order_id: orderId });
    }

    // ── Capture on PayPal ──────────────────────────────────────────────────
    let capture;
    try {
      capture = await capturePayPalOrder(paypalOrderId);
    } catch (captureError: any) {
      console.error(`[PayPal Capture] Capture failed for ${paypalOrderId}:`, captureError);
      await apiSupabase
        .from("moncash_subscription_payments")
        .update({
          status: "failed",
          notes: `Échec de capture PayPal : ${captureError?.message || "erreur inconnue"}`,
        })
        .eq("id", payment.id)
        .in("status", ["redirected", "pending"]);
      return redirectToConfirmation(res, "failed", { order_id: orderId });
    }

    if (capture.status !== "COMPLETED") {
      console.error(`[PayPal Capture] Unexpected status ${capture.status} for ${paypalOrderId}`);
      return redirectToConfirmation(res, "failed", { order_id: orderId });
    }

    // Amount sanity check (USD, two decimals).
    const expectedAmount = Number(payment.amount || 0);
    const capturedAmount = Number(capture.amount || 0);
    if (expectedAmount > 0 && capturedAmount > 0 && Math.abs(expectedAmount - capturedAmount) > 0.01) {
      console.error(
        `[PayPal Capture] Amount mismatch for ${orderId}: expected ${expectedAmount}, got ${capturedAmount}`
      );
      await apiSupabase
        .from("moncash_subscription_payments")
        .update({ status: "failed", notes: "Montant PayPal différent du montant attendu" })
        .eq("id", payment.id)
        .in("status", ["redirected", "pending"]);
      return redirectToConfirmation(res, "failed", { order_id: orderId });
    }

    // ── Atomically claim this payment (only one winner) ────────────────────
    const { data: claimed, error: claimError } = await apiSupabase
      .from("moncash_subscription_payments")
      .update({
        transaction_id: capture.paypalOrderId,
        status: "successful",
        paid_at: new Date().toISOString(),
        confirmed_at: new Date().toISOString(),
        callback_payload: capture.raw || {},
        notes: capture.captureId ? `PayPal capture ${capture.captureId}` : payment.notes,
      })
      .eq("id", payment.id)
      .in("status", ["redirected", "pending"])
      .select("id");

    if (claimError) throw new Error(claimError.message);
    if (!claimed || claimed.length === 0) {
      // Another request already confirmed this payment.
      await recordPartnerCommissionSafely({
        businessId: payment.business_id,
        subscriptionId,
        paymentReference: capture.captureId || capture.paypalOrderId || payment.order_id,
        amount: Number(payment.amount || 0),
        currencyCode: payment.currency_code || "USD",
        triggerEvent: payment.subscription_id ? "renewal" : "initial_payment",
        paymentId: payment.id,
      });

      return redirectToConfirmation(res, "success", {
        order_id: orderId,
        reference: payment.transaction_id,
      });
    }

    try {
      const subscriptionId = await upsertSubscriptionActivation(payment);

      await apiSupabase
        .from("moncash_subscription_payments")
        .update({ subscription_id: subscriptionId })
        .eq("id", payment.id);

      const { data: businessBefore, error: bizBeforeErr } = await apiSupabase
        .from("businesses")
        .select("plan_id")
        .eq("id", payment.business_id)
        .maybeSingle();
      if (bizBeforeErr) throw new Error(bizBeforeErr.message);
      const previousPlanId = businessBefore?.plan_id || null;

      const durationMonths = Math.max(
        1,
        Math.min(12, Number(payment.gateway_payload?.duration_months || payment.duration_months || 1))
      );

      await apiSupabase.from("business_subscription_history").insert({
        business_id: payment.business_id,
        plan_id: payment.plan_id,
        previous_plan_id: previousPlanId,
        action: payment.subscription_id ? "renewed" : "created",
        status_before: payment.status || "pending",
        status_after: "active",
        duration_months: durationMonths,
        notes: `PayPal order ${payment.order_id} · ${durationMonths} mois · ${Number(payment.amount || 0).toFixed(2)} ${payment.currency_code || "USD"}`,
      });

      const { data: businessNameRow } = await apiSupabase
        .from("businesses")
        .select("name")
        .eq("id", payment.business_id)
        .maybeSingle();
      const businessName = businessNameRow?.name || "Un établissement";
      const actionLabel = payment.subscription_id ? "renouvelé" : "souscrit";

      await apiSupabase.from("notifications").insert({
        recipient_role: "super_admin",
        type: "subscription_paid",
        title: `Abonnement ${actionLabel}`,
        message: `${businessName} a ${actionLabel} un abonnement via PayPal (${Number(payment.amount || 0).toFixed(2)} ${payment.currency_code || "USD"}).`,
        metadata: {
          business_id: payment.business_id,
          plan_id: payment.plan_id,
          amount: payment.amount,
          currency_code: payment.currency_code || "USD",
          payment_method: "paypal",
          transaction_id: capture.captureId || capture.paypalOrderId,
          order_id: payment.order_id,
          auto_approved: true,
        },
      });

      // Close the matching pending subscription payment record.
      const { data: spRecord } = await apiSupabase
        .from("subscription_payments")
        .select("id")
        .eq("business_id", payment.business_id)
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (spRecord) {
        await apiSupabase
          .from("subscription_payments")
          .update({
            status: "completed",
            subscription_id: subscriptionId,
            transaction_id: capture.captureId || capture.paypalOrderId,
            completed_at: new Date().toISOString(),
          })
          .eq("id", spRecord.id);
      }

      await recordPartnerCommissionSafely({
        businessId: payment.business_id,
        subscriptionId,
        paymentReference: capture.captureId || capture.paypalOrderId || payment.order_id,
        amount: Number(payment.amount || 0),
        currencyCode: payment.currency_code || "USD",
        triggerEvent: payment.subscription_id ? "renewal" : "initial_payment",
        paymentId: payment.id,
      });

      return redirectToConfirmation(res, "success", {
        order_id: orderId,
        reference: capture.captureId || capture.paypalOrderId,
      });
    } catch (innerError: any) {
      console.error(`[PayPal Capture] Post-capture processing failed for ${orderId}:`, innerError);
      await apiSupabase
        .from("moncash_subscription_payments")
        .update({
          status: "failed",
          notes: `Échec après capture : ${innerError?.message || "erreur inconnue"}`,
        })
        .eq("id", payment.id)
        .eq("status", "successful");
      return redirectToConfirmation(res, "failed", { order_id: orderId });
    }
  } catch (error: any) {
    console.error("[PayPal Capture] Exception:", error);
    return json(res, 500, { error: error?.message || "Impossible de traiter le paiement PayPal" });
  }
}
