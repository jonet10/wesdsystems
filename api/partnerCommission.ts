import { apiSupabase } from "./supabase.js";

export async function recordPartnerCommissionSafely(params: {
  businessId: string;
  subscriptionId: string | null;
  paymentReference: string;
  amount: number;
  currencyCode?: string | null;
  triggerEvent: "initial_payment" | "renewal" | "upgrade";
  paymentId?: string | null;
}) {
  try {
    if (!params.businessId || !params.paymentReference || !Number.isFinite(params.amount) || params.amount <= 0) {
      return null;
    }

    const { data, error } = await apiSupabase.rpc("record_partner_commission_from_payment", {
      p_business_id: params.businessId,
      p_subscription_id: params.subscriptionId,
      p_payment_reference: params.paymentReference,
      p_amount: params.amount,
      p_currency_code: params.currencyCode || "HTG",
      p_trigger_event: params.triggerEvent,
      p_payment_id: params.paymentId || null,
    });

    if (error) {
      console.warn("[PartnerCommission] RPC warning:", error.message);
      return null;
    }
    return data;
  } catch (err: any) {
    console.warn("[PartnerCommission] Unexpected error:", err?.message || err);
    return null;
  }
}
