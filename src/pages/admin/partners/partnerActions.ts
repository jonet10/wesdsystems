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

  // 2. Envoyer le contrat automatiquement après approbation
  try {
    // Récupérer les données du partenaire pour génération du contrat
    const { data: partner, error: partnerError } = await supabase
      .from("partners")
      .select("email, company_name, full_name, country_name, region")
      .eq("id", partnerId)
      .single();

    if (partnerError) throw partnerError;
    if (!partner?.email) throw new Error("Aucun email trouvé pour ce partenaire");

    // Appeler la edge function contract-email pour envoyer le contrat
    const { data, error: functionError } = await supabase.functions.invoke("contract-email", {
      body: {
        partnerId: partnerId,
        adminEmail: partner.email  // Envoyer à l'admin (email du partenaire qui devient admin)
      },
    });

    if (functionError) {
      console.error("Erreur lors de l'envoi du contrat:", functionError);
      // On ne fait pas planter l'approbation si l'email rate
    } else {
      console.log("Contrat envoyé avec succès:", data);
    }
  } catch (emailError) {
    // Erreur email ne doit pas bloquer l'approbation
    console.error("Erreur envoye contrat pendant approval:", emailError);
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