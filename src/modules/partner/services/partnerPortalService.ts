import { supabase } from "@/lib/supabase";
import type {
  CreateClientBusinessPayload,
  PartnerAuditLogRow,
  PartnerBusinessLink,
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
  PayoutMethod,
  SubscriptionPlanRow,
} from "../types";

export const partnerPortalService = {
  async loadPartnerContext(userId: string) {
    const { data: partnerRow, error: partnerErr } = await supabase
      .from("partners")
      .select("*")
      .eq("user_id", userId)
      .maybeSingle();

    if (partnerErr) throw partnerErr;
    if (!partnerRow) return null;

    const partner = partnerRow as PartnerProfile;

    const [
      rolesRes,
      walletRes,
      linksRes,
      directBizRes,
      plansRes,
      commRes,
      txRes,
      payoutRes,
      leadsRes,
      salesRes,
      ticketsRes,
      auditsRes,
      rulesRes,
      refRes,
    ] = await Promise.all([
      supabase.from("partner_roles").select("*").eq("partner_id", partner.id),
      supabase.from("partner_wallets").select("*").eq("partner_id", partner.id).maybeSingle(),
      supabase.from("partner_businesses").select("*").eq("partner_id", partner.id).order("created_at", { ascending: false }),
      supabase
        .from("businesses")
        .select("id, name, owner_name, owner_email, phone, address, country_code, currency_code, language_code, business_type, status, plan_id, referred_by_partner_id, created_by_partner_id, created_at")
        .or(`referred_by_partner_id.eq.${partner.id},created_by_partner_id.eq.${partner.id}`)
        .order("created_at", { ascending: false }),
      supabase.from("subscription_plans").select("*").eq("active", true).order("monthly_price", { ascending: true }),
      supabase.from("partner_commissions").select("*").eq("partner_id", partner.id).order("created_at", { ascending: false }),
      supabase.from("partner_transactions").select("*").eq("partner_id", partner.id).order("created_at", { ascending: false }).limit(200),
      supabase.from("partner_payout_requests").select("*").eq("partner_id", partner.id).order("requested_at", { ascending: false }),
      supabase.from("partner_leads").select("*").eq("partner_id", partner.id).order("created_at", { ascending: false }),
      supabase.from("partner_sales").select("*").eq("partner_id", partner.id).order("created_at", { ascending: false }),
      supabase.from("partner_support_tickets").select("*").eq("partner_id", partner.id).order("created_at", { ascending: false }),
      supabase.from("partner_audit_logs").select("*").eq("partner_id", partner.id).order("created_at", { ascending: false }).limit(200),
      supabase.from("partner_commission_rules").select("*").eq("is_active", true),
      supabase.from("partner_referrals").select("*").eq("partner_id", partner.id).order("created_at", { ascending: false }),
    ]);

    // Ne pas masquer une erreur RLS ou une colonne absente : le portail doit
    // afficher un message explicite plutôt que des listes vides trompeuses.
    const queryResults: Array<[string, { error: { message?: string } | null }]> = [
      ["les rôles", rolesRes],
      ["le portefeuille", walletRes],
      ["les entreprises", directBizRes],
      ["les relations entreprise", linksRes],
      ["les plans", plansRes],
      ["les commissions", commRes],
      ["les transactions", txRes],
      ["les retraits", payoutRes],
      ["les prospects", leadsRes],
      ["les ventes", salesRes],
      ["les tickets", ticketsRes],
      ["le journal", auditsRes],
      ["les règles de commission", rulesRes],
      ["les parrainages", refRes],
    ];
    const failedQuery = queryResults.find(([, result]) => result.error);
    if (failedQuery) {
      const [label, result] = failedQuery;
      throw new Error(
        `Impossible de charger ${label} : ${result.error?.message || "erreur inconnue"}`
      );
    }

    const links = (linksRes.data || []) as PartnerBusinessLink[];
    const linkByBiz = new Map<string, PartnerBusinessLink>();
    links.forEach((l) => linkByBiz.set(l.business_id, l));

    const businesses = ((directBizRes.data || []) as PartnerClientBusiness[]).map((b) => ({
      ...b,
      link: linkByBiz.get(b.id) || null,
    }));

    const businessIds = businesses.map((b) => b.id);
    let subscriptions: PartnerSubscriptionRow[] = [];
    if (businessIds.length > 0) {
      const { data: subData, error: subError } = await supabase
        .from("business_subscriptions")
        .select("*")
        .in("business_id", businessIds)
        .order("created_at", { ascending: false });
      if (subError) {
        throw new Error(`Impossible de charger les abonnements : ${subError.message}`);
      }
      subscriptions = (subData || []).map((s: any) => ({
        ...s,
        price_snapshot: Number(s.price_snapshot || 0),
      }));
    }

    return {
      partner,
      roles: (rolesRes.data || []) as PartnerRoleRow[],
      wallet: (walletRes.data as PartnerWallet | null) || null,
      businesses,
      plans: (plansRes.data || []) as SubscriptionPlanRow[],
      subscriptions,
      commissions: ((commRes.data || []) as any[]).map((c) => ({
        ...c,
        rate_value: Number(c.rate_value || 0),
        base_amount: Number(c.base_amount || 0),
        amount: Number(c.amount || 0),
      })) as PartnerCommissionRow[],
      transactions: ((txRes.data || []) as any[]).map((t) => ({
        ...t,
        amount: Number(t.amount || 0),
        balance_before: Number(t.balance_before || 0),
        balance_after: Number(t.balance_after || 0),
      })) as PartnerTransactionRow[],
      payouts: ((payoutRes.data || []) as any[]).map((p) => ({
        ...p,
        requested_amount: Number(p.requested_amount || 0),
      })) as PartnerPayoutRow[],
      leads: (leadsRes.data || []) as PartnerLeadRow[],
      sales: ((salesRes.data || []) as any[]).map((s) => ({
        ...s,
        amount: Number(s.amount || 0),
      })) as PartnerSaleRow[],
      tickets: (ticketsRes.data || []) as PartnerSupportTicketRow[],
      audits: (auditsRes.data || []) as PartnerAuditLogRow[],
      commissionRules: (rulesRes.data || []) as PartnerCommissionRule[],
      referrals: refRes.data || [],
    };
  },

  async createClientBusiness(payload: CreateClientBusinessPayload) {
    const { data, error } = await supabase.rpc("partner_create_client_business", {
      p_payload: payload,
    });
    if (error) throw error;
    return data as { business_id: string; invitation_token?: string; idempotent_hit?: boolean };
  },

  async requestPayout(amount: number, method: PayoutMethod, details: Record<string, unknown>, note?: string) {
    const { data, error } = await supabase.rpc("request_partner_payout", {
      p_amount: amount,
      p_method: method,
      p_details: details,
      p_note: note || null,
    });
    if (error) throw error;
    return data as PartnerPayoutRow;
  },

  async createLead(partnerId: string, lead: Omit<PartnerLeadRow, "id" | "partner_id" | "converted_business_id" | "created_at">) {
    const { data, error } = await supabase
      .from("partner_leads")
      .insert([{ ...lead, partner_id: partnerId }])
      .select()
      .single();
    if (error) throw error;
    return data as PartnerLeadRow;
  },

  async updateLeadStatus(leadId: string, status: PartnerLeadRow["status"]) {
    const { error } = await supabase.from("partner_leads").update({ status }).eq("id", leadId);
    if (error) throw error;
  },

  async createSupportTicket(
    partnerId: string,
    ticket: { business_id: string; subject: string; description: string; priority: PartnerSupportTicketRow["priority"] }
  ) {
    const { data: userData } = await supabase.auth.getUser();
    const { data, error } = await supabase
      .from("partner_support_tickets")
      .insert([{ ...ticket, partner_id: partnerId, created_by: userData.user?.id || null }])
      .select()
      .single();
    if (error) throw error;
    return data as PartnerSupportTicketRow;
  },

  async updatePartnerSettings(partnerId: string, payload: Partial<PartnerProfile>) {
    const { error } = await supabase
      .from("partners")
      .update({
        display_name: payload.display_name,
        phone: payload.phone,
        whatsapp_number: payload.whatsapp_number,
        company_name: payload.company_name,
        payout_method: payload.payout_method,
        moncash_number: payload.moncash_number,
        natcash_number: payload.natcash_number,
        default_currency: payload.default_currency,
      })
      .eq("id", partnerId);
    if (error) throw error;
  },
};
