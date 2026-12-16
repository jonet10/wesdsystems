export type PartnerLevel = "affiliate" | "reseller" | "agency";
export type PartnerStatus = "pending" | "approved" | "suspended" | "rejected" | "active";
export type PayoutStatus = "pending" | "approved" | "paid" | "rejected" | "cancelled";
export type PayoutMethod =
  | "moncash"
  | "natcash"
  | "bank_transfer"
  | "cash"
  | "paypal"
  | "wise"
  | "mobile_money"
  | "other";
export type CommissionStatus = "available" | "pending" | "paid" | "reversed";

export interface PartnerRow {
  id: string;
  user_id: string | null;
  partner_tier_id: string | null;
  partner_level: PartnerLevel;
  status: PartnerStatus;
  display_name: string;
  full_name?: string | null;
  email: string | null;
  phone: string | null;
  whatsapp_number?: string | null;
  country_code?: string | null;
  country_name?: string | null;
  city?: string | null;
  department?: string | null;
  region?: string | null;
  partner_type?: string | null;
  company_name: string | null;
  referral_code: string;
  referral_url: string | null;
  payout_method: PayoutMethod | null;
  white_label_enabled: boolean;
  notes: string | null;
  rejection_reason?: string | null;
  suspended_reason?: string | null;
  created_at: string;
  approved_at?: string | null;
  reviewed_at?: string | null;
}

export interface PartnerTierRow {
  id: string;
  name: string;
  slug: string;
  recurring_commission_rate: number;
  one_time_commission_rate: number;
  fixed_commission_amount: number;
  active: boolean;
  description: string | null;
}

export interface PartnerWalletRow {
  id: string;
  partner_id: string;
  currency_code: string;
  available_balance: number;
  pending_balance: number;
  lifetime_earnings: number;
  total_payouts: number;
}

export interface PartnerPayoutRow {
  id: string;
  partner_id: string;
  wallet_id: string | null;
  requested_amount: number;
  payout_method: PayoutMethod;
  payout_details: Record<string, unknown> | null;
  status: PayoutStatus;
  requested_at: string;
  processed_at: string | null;
  note: string | null;
}

export interface PartnerCommissionRow {
  id: string;
  partner_id: string;
  business_id: string | null;
  business_subscription_id: string | null;
  commission_type: string;
  source_event: string;
  rate_value: number;
  base_amount: number;
  amount: number;
  currency_code: string;
  status: CommissionStatus;
  period_start: string | null;
  period_end: string | null;
  paid_at: string | null;
  notes: string | null;
  created_at: string;
}

export interface PartnerReferralRow {
  id: string;
  partner_id: string;
  business_id: string | null;
  referral_code: string;
  referral_url: string;
  source: string | null;
  clicks: number;
  signups: number;
  converted_at: string | null;
  first_clicked_at: string;
  last_clicked_at: string;
  created_at: string;
}

export interface PartnerAuditRow {
  id: string;
  partner_id: string | null;
  user_id: string | null;
  step: string;
  outcome: string;
  details: Record<string, unknown>;
  created_at: string;
}

export interface PartnerBusinessRow {
  id: string;
  name: string | null;
  owner_name?: string | null;
  status: string | null;
  business_type: string | null;
  referred_by_partner_id: string | null;
  created_at: string;
}

export interface PartnerSubscriptionRow {
  id: string;
  business_id: string;
  plan_id: string | null;
  status: string | null;
  billing_cycle: string | null;
  price_snapshot: number;
  start_date: string | null;
  end_date: string | null;
  created_at: string;
}

export type PartnerProgramConfig = {
  enabled: boolean;
  autoApprove: boolean;
  defaultTierId: string;
  defaultRecurringRate: number;
  oneTimeRate: number;
  cookieWindowDays: number;
  minPayout: number;
  currency: string;
  referralBaseUrl: string;
  supportEmail: string;
  terms: string;
};

export const DEFAULT_PROGRAM_CONFIG: PartnerProgramConfig = {
  enabled: true,
  autoApprove: false,
  defaultTierId: "",
  defaultRecurringRate: 10,
  oneTimeRate: 0,
  cookieWindowDays: 30,
  minPayout: 1000,
  currency: "HTG",
  referralBaseUrl: "https://wesdsystems.store/register?ref=",
  supportEmail: "support@wesdsystems.com",
  terms: "",
};

export const PARTNER_STATUS_LABELS: Record<PartnerStatus, string> = {
  pending: "En attente",
  approved: "Approuvé",
  active: "Approuvé",
  suspended: "Suspendu",
  rejected: "Refusé",
};

export const PARTNER_LEVEL_LABELS: Record<PartnerLevel, string> = {
  affiliate: "Affilié",
  reseller: "Revendeur",
  agency: "Agence",
};

export const PAYOUT_STATUS_LABELS: Record<PayoutStatus, string> = {
  pending: "En attente",
  approved: "Approuvé",
  paid: "Payé",
  rejected: "Refusé",
  cancelled: "Annulé",
};

export const COMMISSION_STATUS_LABELS: Record<CommissionStatus, string> = {
  available: "Disponible",
  pending: "En attente",
  paid: "Payée",
  reversed: "Annulée",
};

export const PAYOUT_METHOD_LABELS: Record<PayoutMethod, string> = {
  moncash: "MonCash",
  natcash: "NatCash",
  bank_transfer: "Virement bancaire",
  cash: "Espèces",
  paypal: "PayPal",
  wise: "Wise",
  mobile_money: "Mobile Money",
  other: "Autre",
};

export const PARTNER_STATUS_VARIANTS: Record<
  PartnerStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  pending: "secondary",
  approved: "default",
  active: "default",
  suspended: "outline",
  rejected: "destructive",
};

export const PAYOUT_STATUS_VARIANTS: Record<
  PayoutStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  pending: "secondary",
  approved: "outline",
  paid: "default",
  rejected: "destructive",
  cancelled: "outline",
};

export const COMMISSION_STATUS_VARIANTS: Record<
  CommissionStatus,
  "default" | "secondary" | "destructive" | "outline"
> = {
  available: "default",
  pending: "secondary",
  paid: "outline",
  reversed: "destructive",
};

export function isApprovedStatus(status?: string | null): boolean {
  return status === "approved" || status === "active";
}

export function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function formatDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function initials(name?: string | null): string {
  if (!name) return "PA";
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

export function downloadCsv(filename: string, rows: Array<Record<string, unknown>>) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escape = (value: unknown) => {
    const text = value == null ? "" : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  };
  const content = [
    headers.join(","),
    ...rows.map((row) => headers.map((header) => escape(row[header])).join(",")),
  ].join("\r\n");

  const blob = new Blob([`\uFEFF${content}`], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
