export type PartnerRoleType = "referrer" | "reseller" | "manager";
export type PartnerStatus = "pending" | "approved" | "active" | "suspended" | "rejected";
export type PartnerAccessStatus = "none" | "pending_approval" | "authorized" | "revoked";
export type PayoutMethod =
  | "moncash"
  | "natcash"
  | "bank_transfer"
  | "cash"
  | "paypal"
  | "wise"
  | "mobile_money"
  | "other";

export type PayoutStatus = "pending" | "approved" | "paid" | "rejected" | "cancelled";
export type CommissionStatus = "pending" | "validated" | "available" | "paid" | "reversed" | "cancelled";

export interface PartnerProfile {
  id: string;
  user_id: string | null;
  partner_level: "affiliate" | "reseller" | "agency";
  status: PartnerStatus;
  display_name: string;
  full_name?: string | null;
  email: string | null;
  phone: string | null;
  whatsapp_number?: string | null;
  country_code?: string | null;
  country_name?: string | null;
  region?: string | null;
  city?: string | null;
  company_name: string | null;
  referral_code: string;
  referral_url: string | null;
  partner_tier_id: string | null;
  payout_method?: PayoutMethod | null;
  moncash_number?: string | null;
  natcash_number?: string | null;
  white_label_enabled?: boolean;
  can_create_businesses?: boolean;
  default_currency?: string;
  created_at?: string;
}

export interface PartnerRoleRow {
  id: string;
  partner_id: string;
  role_type: PartnerRoleType;
  is_enabled: boolean;
}

export interface PartnerCommissionRule {
  id: string;
  role_type: PartnerRoleType;
  trigger_event: "initial_payment" | "renewal" | "upgrade" | "management_fee";
  commission_mode: "percentage" | "fixed";
  rate_value: number;
  fixed_amount: number;
  is_active: boolean;
  description: string | null;
}

export interface PartnerWallet {
  id: string;
  partner_id: string;
  currency_code: string;
  available_balance: number;
  pending_balance: number;
  lifetime_earnings: number;
  total_payouts: number;
}

export interface PartnerBusinessLink {
  id: string;
  partner_id: string;
  business_id: string;
  relationship_type: "referrer" | "reseller" | "manager" | "creator";
  access_status: PartnerAccessStatus;
  access_scopes: {
    view_overview?: boolean;
    view_subscriptions?: boolean;
    view_invoices?: boolean;
    assist_support?: boolean;
  };
  authorized_at?: string | null;
  revoked_at?: string | null;
  created_at: string;
}

export interface PartnerClientBusiness {
  id: string;
  name: string;
  owner_id?: string | null;
  owner?: string | null;
  owner_name?: string | null;
  owner_email?: string | null;
  phone?: string | null;
  address?: string | null;
  country_code?: string | null;
  currency_code?: string | null;
  language_code?: string | null;
  business_type?: string | null;
  status?: string | null;
  plan_id?: string | null;
  referred_by_partner_id?: string | null;
  created_by_partner_id?: string | null;
  created_at: string;
  link?: PartnerBusinessLink | null;
}

export interface SubscriptionPlanRow {
  id: string;
  name: string;
  monthly_price: number;
  yearly_price: number;
  max_businesses: number;
  max_branches: number;
  max_staff?: number | null;
  active: boolean;
  description?: string | null;
}

export interface PartnerSubscriptionRow {
  id: string;
  business_id: string;
  plan_id: string;
  status: string;
  start_date: string;
  end_date: string | null;
  billing_cycle?: string | null;
  price_snapshot: number;
  currency_code?: string;
}

export interface PartnerLeadRow {
  id: string;
  partner_id: string;
  company_name: string;
  contact_name: string;
  email: string | null;
  phone: string | null;
  business_type: string | null;
  estimated_plan: string | null;
  status: "new" | "contacted" | "qualified" | "converted" | "lost";
  converted_business_id: string | null;
  notes: string | null;
  created_at: string;
}

export interface PartnerSaleRow {
  id: string;
  partner_id: string;
  business_id: string;
  subscription_id: string | null;
  plan_id: string | null;
  amount: number;
  currency_code: string;
  payment_method: string | null;
  payment_status: "pending" | "paid" | "failed" | "refunded";
  payment_reference: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface PartnerCommissionRow {
  id: string;
  partner_id: string;
  business_id: string | null;
  commission_type: string;
  source_event: string;
  partner_role?: PartnerRoleType | null;
  payment_reference?: string | null;
  rate_value: number;
  base_amount: number;
  amount: number;
  currency_code: string;
  status: CommissionStatus;
  notes?: string | null;
  created_at: string;
}

export interface PartnerTransactionRow {
  id: string;
  partner_id: string;
  wallet_id: string | null;
  transaction_type: "commission" | "payout" | "adjustment" | "bonus" | "reversal";
  amount: number;
  balance_before: number;
  balance_after: number;
  reference_table: string | null;
  reference_id: string | null;
  note: string | null;
  created_at: string;
}

export interface PartnerPayoutRow {
  id: string;
  partner_id: string;
  requested_amount: number;
  payout_method: PayoutMethod;
  payout_details?: Record<string, unknown> | null;
  status: PayoutStatus;
  requested_at: string;
  processed_at?: string | null;
  note: string | null;
}

export interface PartnerSupportTicketRow {
  id: string;
  partner_id: string;
  business_id: string;
  subject: string;
  description: string;
  priority: "low" | "normal" | "high" | "urgent";
  status: "open" | "in_progress" | "resolved" | "closed";
  created_at: string;
}

export interface PartnerAuditLogRow {
  id: string;
  partner_id: string | null;
  business_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface CreateClientBusinessPayload {
  business_name: string;
  owner_name: string;
  owner_email: string;
  phone?: string;
  address?: string;
  country_code: string;
  business_type: string;
  currency_code: string;
  language_code: string;
  plan_id: string;
  notes?: string;
  idempotency_key: string;
}
