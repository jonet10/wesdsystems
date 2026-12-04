import { supabase } from "@/lib/supabase";

export async function approvePartner(partnerId: string, tierId?: string | null) {
  const { error } = await supabase.rpc("approve_partner_application", {
    p_partner_id: partnerId,
    p_partner_tier_id: tierId || null,
  });
  if (error) throw error;
}

export async function rejectPartner(partnerId: string, reason?: string | null) {
  const { error } = await supabase.rpc("reject_partner_application", {
    p_partner_id: partnerId,
    p_rejection_reason: reason?.trim() || null,
  });
  if (error) throw error;
}

export async function suspendPartner(partnerId: string) {
  const { error } = await supabase.rpc("suspend_partner_application", {
    p_partner_id: partnerId,
  });
  if (error) throw error;
}

export async function updatePartnerRecord(
  partnerId: string,
  payload: Record<string, unknown>
) {
  const { error } = await supabase.from("partners").update(payload).eq("id", partnerId);
  if (error) throw error;
}
