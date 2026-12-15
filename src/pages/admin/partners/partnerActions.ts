import { supabase } from "@/lib/supabase";

/**
 * Approuve une application partenaire et envoie automatiquement le contrat par email
 */
export async function approvePartner(partnerId: string, tierId?: string | null) {
  // 1. Approuver l'application via la RPC existante
  const { error: approveError } = await supabase.rpc("approve_partner_application", {
    p_partner_id: partnerId,
    p_partner_tier_id: tierId || null,
  });

  if (approveError) throw approveError;

  // 2. Envoyer le contrat automatiquement après approbation (admin + partenaire)
  //    Aucun bouton supplémentaire : l'approbation déclenche l'envoi.
  try {
    const { data, error: functionError } = await supabase.functions.invoke("contract-email", {
      body: { partnerId },
    });

    if (functionError) {
      console.error("Erreur lors de l'envoi du contrat:", functionError);
      // Une erreur d'email ne doit pas bloquer l'approbation
    } else {
      console.log("Contrat envoyé:", data);
    }
  } catch (emailError) {
    console.error("Erreur envoi contrat pendant l'approbation:", emailError);
  }
}

/**
 * Rejette une application partenaire
 */
export async function rejectPartner(partnerId: string, reason?: string | null) {
  const { error } = await supabase.rpc("reject_partner_application", {
    p_partner_id: partnerId,
    p_rejection_reason: reason?.trim() || null,
  });
  if (error) throw error;
}

/**
 * Suspend une application partenaire
 */
export async function suspendPartner(partnerId: string) {
  const { error } = await supabase.rpc("suspend_partner_application", {
    p_partner_id: partnerId,
  });
  if (error) throw error;
}

/**
 * Met à jour le enregistrement partenaire
 */
export async function updatePartnerRecord(
  partnerId: string,
  payload: Record<string, unknown>
) {
  const { error } = await supabase.from("partners").update(payload).eq("id", partnerId);
  if (error) throw error;
}

/**
 * Attribue les rôles actifs (referrer, reseller, manager) à un partenaire
 */
export async function setPartnerRoles(
  partnerId: string,
  roles: Array<"referrer" | "reseller" | "manager">
) {
  const { error } = await supabase.rpc("admin_set_partner_roles", {
    p_partner_id: partnerId,
    p_roles: roles,
  });
  if (error) throw error;
}