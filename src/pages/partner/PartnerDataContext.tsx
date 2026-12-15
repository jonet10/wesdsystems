import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { partnerPortalService } from "@/modules/partner/services/partnerPortalService";
import type {
  PartnerAuditLogRow,
  PartnerClientBusiness,
  PartnerCommissionRow,
  PartnerCommissionRule,
  PartnerLeadRow,
  PartnerPayoutRow,
  PartnerProfile,
  PartnerRoleRow,
  PartnerSaleRow,
  PartnerSubscriptionRow,
  PartnerSupportTicketRow,
  PartnerTransactionRow,
  PartnerWallet,
  SubscriptionPlanRow,
} from "@/modules/partner/types";

interface PartnerDataContextValue {
  loading: boolean;
  error: string | null;
  partner: PartnerProfile | null;
  roles: PartnerRoleRow[];
  wallet: PartnerWallet | null;
  businesses: PartnerClientBusiness[];
  plans: SubscriptionPlanRow[];
  subscriptions: PartnerSubscriptionRow[];
  commissions: PartnerCommissionRow[];
  transactions: PartnerTransactionRow[];
  payouts: PartnerPayoutRow[];
  leads: PartnerLeadRow[];
  sales: PartnerSaleRow[];
  tickets: PartnerSupportTicketRow[];
  audits: PartnerAuditLogRow[];
  commissionRules: PartnerCommissionRule[];
  referrals: any[];
  isApproved: boolean;
  isSuspended: boolean;
  refresh: () => Promise<void>;
}

const PartnerDataContext = createContext<PartnerDataContextValue | null>(null);

export function PartnerDataProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [partner, setPartner] = useState<PartnerProfile | null>(null);
  const [roles, setRoles] = useState<PartnerRoleRow[]>([]);
  const [wallet, setWallet] = useState<PartnerWallet | null>(null);
  const [businesses, setBusinesses] = useState<PartnerClientBusiness[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlanRow[]>([]);
  const [subscriptions, setSubscriptions] = useState<PartnerSubscriptionRow[]>([]);
  const [commissions, setCommissions] = useState<PartnerCommissionRow[]>([]);
  const [transactions, setTransactions] = useState<PartnerTransactionRow[]>([]);
  const [payouts, setPayouts] = useState<PartnerPayoutRow[]>([]);
  const [leads, setLeads] = useState<PartnerLeadRow[]>([]);
  const [sales, setSales] = useState<PartnerSaleRow[]>([]);
  const [tickets, setTickets] = useState<PartnerSupportTicketRow[]>([]);
  const [audits, setAudits] = useState<PartnerAuditLogRow[]>([]);
  const [commissionRules, setCommissionRules] = useState<PartnerCommissionRule[]>([]);
  const [referrals, setReferrals] = useState<any[]>([]);

  const refresh = useCallback(async () => {
    if (!profile?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await partnerPortalService.loadPartnerContext(profile.id);
      if (!data) {
        setPartner(null);
      } else {
        setPartner(data.partner);
        setRoles(data.roles);
        setWallet(data.wallet);
        setBusinesses(data.businesses);
        setPlans(data.plans);
        setSubscriptions(data.subscriptions);
        setCommissions(data.commissions);
        setTransactions(data.transactions);
        setPayouts(data.payouts);
        setLeads(data.leads);
        setSales(data.sales);
        setTickets(data.tickets);
        setAudits(data.audits);
        setCommissionRules(data.commissionRules);
        setReferrals(data.referrals);
      }
    } catch (err: any) {
      console.error("[PartnerDataProvider] load error:", err);
      setError(err?.message || "Erreur de chargement du portail partenaire.");
    } finally {
      setLoading(false);
    }
  }, [profile?.id]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const isApproved = partner?.status === "approved" || partner?.status === "active";
  const isSuspended = partner?.status === "suspended";

  const value = useMemo<PartnerDataContextValue>(
    () => ({
      loading,
      error,
      partner,
      roles,
      wallet,
      businesses,
      plans,
      subscriptions,
      commissions,
      transactions,
      payouts,
      leads,
      sales,
      tickets,
      audits,
      commissionRules,
      referrals,
      isApproved,
      isSuspended,
      refresh,
    }),
    [
      loading,
      error,
      partner,
      roles,
      wallet,
      businesses,
      plans,
      subscriptions,
      commissions,
      transactions,
      payouts,
      leads,
      sales,
      tickets,
      audits,
      commissionRules,
      referrals,
      isApproved,
      isSuspended,
      refresh,
    ]
  );

  return <PartnerDataContext.Provider value={value}>{children}</PartnerDataContext.Provider>;
}

export function usePartnerData() {
  const ctx = useContext(PartnerDataContext);
  if (!ctx) {
    throw new Error("usePartnerData doit être utilisé dans PartnerDataProvider");
  }
  return ctx;
}
