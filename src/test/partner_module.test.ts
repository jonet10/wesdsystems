import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import fr from "@/locales/fr.json";
import en from "@/locales/en.json";
import es from "@/locales/es.json";
import ht from "@/locales/ht.json";
import { BUSINESS_MODULE_OPTIONS } from "@/lib/modules";
import { generateContractHtml } from "@/modules/partner/services/contractService";
import { partnerPortalService } from "@/modules/partner/services/partnerPortalService";
import { supabase } from "@/lib/supabase";

describe("Module Partenaire WESD Systems — Validation & Sécurité", () => {
  it("supporte les 4 langues obligatoires (fr, ht, en, es) avec toutes les clés partenaire", () => {
    const requiredSidebarKeys = [
      "partnerOverview",
      "partnerBusinesses",
      "partnerCreateBusiness",
      "partnerLeads",
      "partnerSales",
      "partnerSubscriptions",
      "partnerCommissions",
      "partnerWallet",
      "partnerPayouts",
      "partnerSupport",
      "partnerReferrals",
      "partnerSettings",
    ];
    const requiredPartnerKeys = [
      "portalTitle",
      "portalSubtitle",
      "totalBusinesses",
      "activeBusinesses",
      "pendingBusinesses",
      "suspendedBusinesses",
      "activeSubscriptions",
      "generatedRevenue",
      "pendingCommissions",
      "availableCommissions",
      "totalWithdrawn",
      "monthlyPerformance",
      "authorized",
      "revoked",
    ];

    for (const locale of [fr, en, es, ht] as any[]) {
      for (const k of requiredSidebarKeys) {
        expect(locale.sidebar?.[k], `Missing sidebar.${k}`).toBeTruthy();
      }
      for (const k of requiredPartnerKeys) {
        expect(locale.partner?.[k], `Missing partner.${k}`).toBeTruthy();
      }
    }
  });

  it("aligne tous les types d'entreprises du frontend avec la contrainte SQL businesses_type_check", () => {
    const sqlPath = path.resolve(
      process.cwd(),
      "supabase/migrations/20261215_partner_platform_restructure.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    for (const mod of BUSINESS_MODULE_OPTIONS) {
      expect(sql).toContain(`'${mod.value}'`);
    }
  });

  it("garantit que la migration SQL contient les garde-fous critiques (idempotence, RLS, anti-doublon, suspension)", () => {
    const sqlPath = path.resolve(
      process.cwd(),
      "supabase/migrations/20261215_partner_platform_restructure.sql"
    );
    const sql = fs.readFileSync(sqlPath, "utf8");

    expect(sql).toContain("CREATE UNIQUE INDEX IF NOT EXISTS idx_partner_commissions_idempotency");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.partner_create_client_business");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.set_partner_business_access");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.request_partner_payout");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.process_partner_payout_request");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.record_partner_commission_from_payment");
    expect(sql).toContain("status IN ('approved', 'active')");
    expect(sql).toContain("ENABLE ROW LEVEL SECURITY");
  });

  it("génère un contrat HTML valide sans erreur syntaxique CSS", () => {
    const html = generateContractHtml({
      id: "app-1",
      businessName: "Le Relais",
      businessType: "restaurant",
      contactName: "Jean Pierre",
      contactEmail: "jean@relais.ht",
      countryName: "Haïti",
      countryCode: "HT",
      region: "Ouest",
      paymentMethod: "moncash",
      plan: "pro",
      subscriptionStatus: "approved",
      createdAt: new Date().toISOString(),
    } as any);

    expect(html).toContain("color: #2d3748;");
    expect(html).not.toContain("color = #2d3748;");
    expect(html).toContain("Le Relais");
  });

  describe("Appels RPC du service Partenaire (mocked)", () => {
    beforeEach(() => {
      vi.restoreAllMocks();
    });

    it("appelle partner_create_client_business avec la clé d'idempotence", async () => {
      const rpcSpy = vi.spyOn(supabase, "rpc").mockResolvedValue({
        data: { business_id: "biz-123", invitation_token: "tok-abc", idempotent_hit: false },
        error: null,
      } as any);

      const res = await partnerPortalService.createClientBusiness({
        business_name: "Hotel Soleil",
        owner_name: "Marc Antoine",
        owner_email: "marc@soleil.ht",
        country_code: "HT",
        business_type: "restaurant",
        currency_code: "HTG",
        language_code: "fr",
        plan_id: "pro",
        idempotency_key: "idem-001",
      });

      expect(rpcSpy).toHaveBeenCalledWith("partner_create_client_business", {
        p_payload: expect.objectContaining({
          business_name: "Hotel Soleil",
          idempotency_key: "idem-001",
        }),
      });
      expect(res.business_id).toBe("biz-123");
      expect(res.invitation_token).toBe("tok-abc");
    });

    it("appelle request_partner_payout avec montant et méthode validés", async () => {
      const rpcSpy = vi.spyOn(supabase, "rpc").mockResolvedValue({
        data: { id: "pay-1", requested_amount: 2500, status: "pending" },
        error: null,
      } as any);

      const res = await partnerPortalService.requestPayout(
        2500,
        "moncash",
        { account: "+50937000000" },
        "Retrait mensuel"
      );

      expect(rpcSpy).toHaveBeenCalledWith("request_partner_payout", {
        p_amount: 2500,
        p_method: "moncash",
        p_details: { account: "+50937000000" },
        p_note: "Retrait mensuel",
      });
      expect(res.status).toBe("pending");
    });
  });
});
