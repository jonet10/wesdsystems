import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { supabase } from "@/lib/supabase";
import {
  DEFAULT_PROGRAM_CONFIG,
  isApprovedStatus,
  type PartnerAuditRow,
  type PartnerBusinessRow,
  type PartnerCommissionRow,
  type PartnerPayoutRow,
  type PartnerProgramConfig,
  type PartnerReferralRow,
  type PartnerRow,
  type PartnerSubscriptionRow,
  type PartnerTierRow,
  type PartnerWalletRow,
} from "./types";

interface PartnersDataValue {
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  refresh: () => Promise<void>;
  partners: PartnerRow[];
  tiers: PartnerTierRow[];
  wallets: PartnerWalletRow[];
  commissions: PartnerCommissionRow[];
  payouts: PartnerPayoutRow[];
  referrals: PartnerReferralRow[];
  audits: PartnerAuditRow[];
  businesses: PartnerBusinessRow[];
  subscriptions: PartnerSubscriptionRow[];
  programConfig: PartnerProgramConfig;
  tierById: Map<string, PartnerTierRow>;
  partnerById: Map<string, PartnerRow>;
  walletByPartner: Map<string, PartnerWalletRow>;
  businessesByPartner: Map<string, PartnerBusinessRow[]>;
  subscriptionsByBusiness: Map<string, PartnerSubscriptionRow[]>;
  commissionsByPartner: Map<string, PartnerCommissionRow[]>;
  payoutsByPartner: Map<string, PartnerPayoutRow[]>;
  auditsByPartner: Map<string, PartnerAuditRow[]>;
  activePartners: PartnerRow[];
  pendingApplications: PartnerRow[];
  pendingPayouts: PartnerPayoutRow[];
  monthlyCommissions: number;
  lifetimeCommissions: number;
  totalWalletBalance: number;
  pendingWalletBalance: number;
  totalReferralClicks: number;
  totalReferralSignups: number;
  totalReferralConversions: number;
}

const PartnersDataContext = createContext<PartnersDataValue | null>(null);

const toNumber = (value: unknown) => Number(value || 0);

function parseProgramConfig(rows: Array<{ key: string; value: string | null }>): PartnerProgramConfig {
  const map = new Map(rows.map((row) => [row.key, row.value ?? ""]));
  const bool = (key: string, fallback: boolean) => {
    const value = map.get(key);
    if (value == null || value === "") return fallback;
    return value === "true" || value === "1";
  };
  const num = (key: string, fallback: number) => {
    const parsed = Number(map.get(key));
    return Number.isFinite(parsed) && map.has(key) ? parsed : fallback;
  };
  return {
    enabled: bool("partner_program_enabled", DEFAULT_PROGRAM_CONFIG.enabled),
    autoApprove: bool("partner_auto_approve", DEFAULT_PROGRAM_CONFIG.autoApprove),
    defaultTierId: map.get("partner_default_tier_id") || DEFAULT_PROGRAM_CONFIG.defaultTierId,
    defaultRecurringRate: num("partner_default_recurring_rate", DEFAULT_PROGRAM_CONFIG.defaultRecurringRate),
    oneTimeRate: num("partner_one_time_rate", DEFAULT_PROGRAM_CONFIG.oneTimeRate),
    cookieWindowDays: num("partner_cookie_window_days", DEFAULT_PROGRAM_CONFIG.cookieWindowDays),
    minPayout: num("partner_min_payout", DEFAULT_PROGRAM_CONFIG.minPayout),
    currency: map.get("partner_currency") || DEFAULT_PROGRAM_CONFIG.currency,
    referralBaseUrl: map.get("partner_referral_base_url") || DEFAULT_PROGRAM_CONFIG.referralBaseUrl,
    supportEmail: map.get("partner_support_email") || DEFAULT_PROGRAM_CONFIG.supportEmail,
    terms: map.get("partner_terms") || DEFAULT_PROGRAM_CONFIG.terms,
  };
}

export function PartnersDataProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [partners, setPartners] = useState<PartnerRow[]>([]);
  const [tiers, setTiers] = useState<PartnerTierRow[]>([]);
  const [wallets, setWallets] = useState<PartnerWalletRow[]>([]);
  const [commissions, setCommissions] = useState<PartnerCommissionRow[]>([]);
  const [payouts, setPayouts] = useState<PartnerPayoutRow[]>([]);
  const [referrals, setReferrals] = useState<PartnerReferralRow[]>([]);
  const [audits, setAudits] = useState<PartnerAuditRow[]>([]);
  const [businesses, setBusinesses] = useState<PartnerBusinessRow[]>([]);
  const [subscriptions, setSubscriptions] = useState<PartnerSubscriptionRow[]>([]);
  const [programConfig, setProgramConfig] = useState<PartnerProgramConfig>(DEFAULT_PROGRAM_CONFIG);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const results = await Promise.all([
        supabase
          .from("partners")
          .select(
            "id, user_id, partner_tier_id, partner_level, status, display_name, full_name, email, phone, whatsapp_number, country_code, country_name, city, department, region, partner_type, company_name, referral_code, referral_url, payout_method, white_label_enabled, notes, rejection_reason, suspended_reason, created_at, approved_at, reviewed_at"
          )
          .order("created_at", { ascending: false }),
        supabase
          .from("partner_tiers")
          .select(
            "id, name, slug, recurring_commission_rate, one_time_commission_rate, fixed_commission_amount, active, description"
          )
          .order("created_at", { ascending: true }),
        supabase
          .from("partner_wallets")
          .select(
            "id, partner_id, currency_code, available_balance, pending_balance, lifetime_earnings, total_payouts"
          )
          .order("created_at", { ascending: false }),
        supabase
          .from("partner_commissions")
          .select(
            "id, partner_id, business_id, business_subscription_id, commission_type, source_event, rate_value, base_amount, amount, currency_code, status, period_start, period_end, paid_at, notes, created_at"
          )
          .order("created_at", { ascending: false })
          .limit(1000),
        supabase
          .from("partner_payout_requests")
          .select(
            "id, partner_id, wallet_id, requested_amount, payout_method, payout_details, status, requested_at, processed_at, note"
          )
          .order("requested_at", { ascending: false })
          .limit(1000),
        supabase
          .from("partner_referrals")
          .select(
            "id, partner_id, business_id, referral_code, referral_url, source, clicks, signups, converted_at, first_clicked_at, last_clicked_at, created_at"
          )
          .order("created_at", { ascending: false })
          .limit(1000),
        supabase
          .from("partner_application_audit_logs")
          .select("id, partner_id, user_id, step, outcome, details, created_at")
          .order("created_at", { ascending: false })
          .limit(1000),
        supabase
          .from("businesses")
          .select("id, name, owner_name, status, business_type, referred_by_partner_id, created_at")
          .order("created_at", { ascending: false }),
        supabase
          .from("business_subscriptions")
          .select("id, business_id, plan_id, status, billing_cycle, price_snapshot, start_date, end_date, created_at")
          .order("created_at", { ascending: false }),
        supabase.from("app_config").select("key, value").like("key", "partner_%"),
      ]);

      const firstError = results.find((result) => result.error)?.error;
      if (firstError) throw firstError;

      const [
        partnerResult,
        tierResult,
        walletResult,
        commissionResult,
        payoutResult,
        referralResult,
        auditResult,
        businessResult,
        subscriptionResult,
        configResult,
      ] = results;

      setPartners(
        ((partnerResult.data || []) as any[]).map((row) => ({
          ...row,
          white_label_enabled: Boolean(row.white_label_enabled),
        })) as PartnerRow[]
      );
      setTiers(
        ((tierResult.data || []) as any[]).map((row) => ({
          ...row,
          recurring_commission_rate: toNumber(row.recurring_commission_rate),
          one_time_commission_rate: toNumber(row.one_time_commission_rate),
          fixed_commission_amount: toNumber(row.fixed_commission_amount),
        })) as PartnerTierRow[]
      );
      setWallets(
        ((walletResult.data || []) as any[]).map((row) => ({
          ...row,
          available_balance: toNumber(row.available_balance),
          pending_balance: toNumber(row.pending_balance),
          lifetime_earnings: toNumber(row.lifetime_earnings),
          total_payouts: toNumber(row.total_payouts),
        })) as PartnerWalletRow[]
      );
      setCommissions(
        ((commissionResult.data || []) as any[]).map((row) => ({
          ...row,
          rate_value: toNumber(row.rate_value),
          base_amount: toNumber(row.base_amount),
          amount: toNumber(row.amount),
        })) as PartnerCommissionRow[]
      );
      setPayouts(
        ((payoutResult.data || []) as any[]).map((row) => ({
          ...row,
          requested_amount: toNumber(row.requested_amount),
        })) as PartnerPayoutRow[]
      );
      setReferrals(
        ((referralResult.data || []) as any[]).map((row) => ({
          ...row,
          clicks: toNumber(row.clicks),
          signups: toNumber(row.signups),
        })) as PartnerReferralRow[]
      );
      setAudits((auditResult.data || []) as PartnerAuditRow[]);
      setBusinesses(
        ((businessResult.data || []) as any[]).map((row) => ({
          ...row,
          name: row.name || null,
        })) as PartnerBusinessRow[]
      );
      setSubscriptions(
        ((subscriptionResult.data || []) as any[]).map((row) => ({
          ...row,
          price_snapshot: toNumber(row.price_snapshot),
        })) as PartnerSubscriptionRow[]
      );
      setProgramConfig(
        parseProgramConfig((configResult.data || []) as Array<{ key: string; value: string | null }>)
      );
      setLastUpdated(new Date());
    } catch (loadError: any) {
      const message = loadError?.message || "Impossible de charger les données partenaires.";
      setError(message);
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const derived = useMemo(() => {
    const tierById = new Map(tiers.map((tier) => [tier.id, tier]));
    const partnerById = new Map(partners.map((partner) => [partner.id, partner]));
    const walletByPartner = new Map(wallets.map((wallet) => [wallet.partner_id, wallet]));

    const businessesByPartner = new Map<string, PartnerBusinessRow[]>();
    businesses.forEach((business) => {
      if (!business.referred_by_partner_id) return;
      const list = businessesByPartner.get(business.referred_by_partner_id) || [];
      list.push(business);
      businessesByPartner.set(business.referred_by_partner_id, list);
    });

    const subscriptionsByBusiness = new Map<string, PartnerSubscriptionRow[]>();
    subscriptions.forEach((subscription) => {
      const list = subscriptionsByBusiness.get(subscription.business_id) || [];
      list.push(subscription);
      subscriptionsByBusiness.set(subscription.business_id, list);
    });

    const groupByPartner = <T extends { partner_id: string }>(rows: T[]) => {
      const map = new Map<string, T[]>();
      rows.forEach((row) => {
        const list = map.get(row.partner_id) || [];
        list.push(row);
        map.set(row.partner_id, list);
      });
      return map;
    };

    const auditsByPartner = new Map<string, PartnerAuditRow[]>();
    audits.forEach((audit) => {
      if (!audit.partner_id) return;
      const list = auditsByPartner.get(audit.partner_id) || [];
      list.push(audit);
      auditsByPartner.set(audit.partner_id, list);
    });

    const activePartners = partners.filter((partner) => isApprovedStatus(partner.status));
    const pendingApplications = partners.filter((partner) => partner.status === "pending");
    const pendingPayouts = payouts.filter((payout) => payout.status === "pending");

    const now = new Date();
    const monthlyCommissions = commissions
      .filter((commission) => {
        const created = new Date(commission.created_at);
        return (
          created.getMonth() === now.getMonth() &&
          created.getFullYear() === now.getFullYear() &&
          commission.status !== "reversed"
        );
      })
      .reduce((sum, commission) => sum + commission.amount, 0);

    const lifetimeCommissions = commissions
      .filter((commission) => commission.status !== "reversed")
      .reduce((sum, commission) => sum + commission.amount, 0);

    return {
      tierById,
      partnerById,
      walletByPartner,
      businessesByPartner,
      subscriptionsByBusiness,
      commissionsByPartner: groupByPartner(commissions),
      payoutsByPartner: groupByPartner(payouts),
      auditsByPartner,
      activePartners,
      pendingApplications,
      pendingPayouts,
      monthlyCommissions,
      lifetimeCommissions,
      totalWalletBalance: wallets.reduce((sum, wallet) => sum + wallet.available_balance, 0),
      pendingWalletBalance: wallets.reduce((sum, wallet) => sum + wallet.pending_balance, 0),
      totalReferralClicks: referrals.reduce((sum, referral) => sum + referral.clicks, 0),
      totalReferralSignups: referrals.reduce((sum, referral) => sum + referral.signups, 0),
      totalReferralConversions: referrals.filter((referral) => Boolean(referral.converted_at)).length,
    };
  }, [audits, businesses, commissions, partners, payouts, referrals, subscriptions, tiers, wallets]);

  const value: PartnersDataValue = {
    loading,
    error,
    lastUpdated,
    refresh,
    partners,
    tiers,
    wallets,
    commissions,
    payouts,
    referrals,
    audits,
    businesses,
    subscriptions,
    programConfig,
    ...derived,
  };

  return <PartnersDataContext.Provider value={value}>{children}</PartnersDataContext.Provider>;
}

export function usePartnersData(): PartnersDataValue {
  const context = useContext(PartnersDataContext);
  if (!context) {
    throw new Error("usePartnersData must be used inside PartnersDataProvider");
  }
  return context;
}
