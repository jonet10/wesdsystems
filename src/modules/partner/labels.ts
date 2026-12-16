/**
 * French labels for partner portal values stored as machine codes in Supabase.
 * The codes stay unchanged in filters/exports; only the display is translated.
 */

const translate = (map: Record<string, string>, value?: string | null, fallback = "—") => {
  if (!value) return fallback;
  return map[value] || value.replace(/_/g, " ");
};

export const partnerRoleLabels: Record<string, string> = {
  referrer: "Apporteur d'affaires",
  reseller: "Revendeur",
  manager: "Gestionnaire",
  creator: "Créateur",
};

export const triggerEventLabels: Record<string, string> = {
  initial_payment: "Premier paiement",
  renewal: "Renouvellement",
  upgrade: "Montée de plan",
  management_fee: "Frais de gestion",
};

export const commissionStatusLabels: Record<string, string> = {
  pending: "En attente",
  validated: "Validée",
  available: "Disponible",
  paid: "Payée",
  reversed: "Annulée",
  cancelled: "Annulée",
};

export const payoutStatusLabels: Record<string, string> = {
  pending: "En attente",
  approved: "Approuvée",
  paid: "Payée",
  rejected: "Rejetée",
  cancelled: "Annulée",
};

export const payoutMethodLabels: Record<string, string> = {
  moncash: "MonCash",
  natcash: "NatCash",
  bank_transfer: "Virement bancaire",
  cash: "Espèces (bureau)",
  paypal: "PayPal",
  wise: "Wise",
  mobile_money: "Argent mobile",
  other: "Autre",
};

export const businessStatusLabels: Record<string, string> = {
  active: "Active",
  pending: "En attente",
  trialing: "En essai",
  suspended: "Suspendue",
  cancelled: "Annulée",
  inactive: "Inactive",
};

export const subscriptionStatusLabels: Record<string, string> = {
  active: "Active",
  trialing: "En essai",
  pending: "En attente",
  past_due: "En retard",
  cancelled: "Annulée",
  expired: "Expirée",
};

export const accessStatusLabels: Record<string, string> = {
  none: "Parrainage seul",
  pending_approval: "En attente d'autorisation",
  authorized: "Autorisé",
  revoked: "Révoqué",
};

export const leadStatusLabels: Record<string, string> = {
  new: "Nouveau",
  contacted: "Contacté",
  qualified: "Qualifié",
  converted: "Converti",
  lost: "Perdu",
};

export const ticketPriorityLabels: Record<string, string> = {
  low: "Basse",
  normal: "Normale",
  high: "Haute",
  urgent: "Urgente",
};

export const ticketStatusLabels: Record<string, string> = {
  open: "Ouverte",
  in_progress: "En cours",
  resolved: "Résolue",
  closed: "Fermée",
};

export const paymentStatusLabels: Record<string, string> = {
  pending: "En attente",
  paid: "Payée",
  failed: "Échouée",
  refunded: "Remboursée",
};

export const transactionTypeLabels: Record<string, string> = {
  commission: "Commission",
  payout: "Retrait",
  adjustment: "Ajustement",
  bonus: "Bonus",
  reversal: "Reversement",
};

export const auditActionLabels: Record<string, string> = {
  business_created: "Entreprise créée",
  business_activated: "Entreprise activée",
  access_authorized: "Accès autorisé",
  access_revoked: "Accès révoqué",
  subscription_created: "Abonnement créé",
  payment_received: "Paiement reçu",
  commission_recorded: "Commission enregistrée",
  payout_requested: "Retrait demandé",
};

export const planNameLabels: Record<string, string> = {
  STARTER: "Démarrage",
  Professional: "Professionnel",
  Enterprise: "Entreprise",
  Basic: "Démarrage",
  Pro: "Professionnel",
  Premium: "Entreprise",
};

const planDescriptionLabels: Record<string, string> = {
  "Plan SaaS multi-tenant": "Plan SaaS multi-tenant",
  "Analytics, loyalty and customer credit": "Analyses, fidélité et crédit client",
  "Unlimited branches and staff with advanced access": "Succursales et employés illimités avec accès avancé",
};

export function partnerRoleLabel(value?: string | null) {
  return translate(partnerRoleLabels, value);
}

export function triggerEventLabel(value?: string | null) {
  return translate(triggerEventLabels, value);
}

export function commissionStatusLabel(value?: string | null) {
  return translate(commissionStatusLabels, value);
}

export function payoutStatusLabel(value?: string | null) {
  return translate(payoutStatusLabels, value);
}

export function payoutMethodLabel(value?: string | null) {
  return translate(payoutMethodLabels, value);
}

export function businessStatusLabel(value?: string | null, fallback = "Active") {
  if (!value) return fallback;
  return businessStatusLabels[value] || value.replace(/_/g, " ");
}

export function subscriptionStatusLabel(value?: string | null) {
  return translate(subscriptionStatusLabels, value);
}

export function accessStatusLabel(value?: string | null) {
  return translate(accessStatusLabels, value, "Parrainage seul");
}

export function leadStatusLabel(value?: string | null) {
  return translate(leadStatusLabels, value);
}

export function ticketPriorityLabel(value?: string | null) {
  return translate(ticketPriorityLabels, value);
}

export function ticketStatusLabel(value?: string | null) {
  return translate(ticketStatusLabels, value);
}

export function paymentStatusLabel(value?: string | null) {
  return translate(paymentStatusLabels, value);
}

export function transactionTypeLabel(value?: string | null) {
  return translate(transactionTypeLabels, value);
}

export function auditActionLabel(value?: string | null) {
  return translate(auditActionLabels, value);
}

export function planNameLabel(value?: string | null) {
  return translate(planNameLabels, value);
}

export function planDescriptionLabel(value?: string | null, fallback?: string) {
  if (!value) return fallback || "Plan SaaS multi-tenant";
  return planDescriptionLabels[value] || value;
}
