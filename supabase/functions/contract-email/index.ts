/**
 * Supabase Edge Function: contract-email
 * -----------------------------------------------------------------------------
 * Déclenché automatiquement après approbation admin d'une inscription partenaire.
 * Envoie le contrat d'utilisation :
 *   - à l'administrateur du système (super admin) => copie de contrôle
 *   - au partenaire approuvé => contrat à signer
 *
 * Déploiement : supabase functions deploy contract-email --no-verify-jwt
 * Secrets requis :
 *   RESEND_API_KEY
 *   RESEND_FROM_EMAIL (ex: onboarding@wesdsystems.store)
 * Optionnel :
 *   CONTRACT_ADMIN_EMAIL (sinon lue dans public.app_config.contract_admin_email,
 *   sinon repli sur les profils super_admin/admin)
 *
 * Trigger depuis l'application :
 *   POST /functions/v1/contract-email
 *   Body: { partnerId: "uuid" }
 */

const corsHeadersFor = (origin: string | null) => {
  const configured = (Deno.env.get("ALLOWED_ORIGINS") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allowOrigin = configured.length > 0
    ? (origin && configured.includes(origin) ? origin : configured[0])
    : origin || "*";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
};

const json = (body: unknown, status: number, cors: Record<string, string>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const esc = (value: unknown): string =>
  String(value ?? "—")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Appel PostgREST direct avec la clé service_role (aucune dépendance externe). */
async function rest(
  supabaseUrl: string,
  serviceKey: string,
  path: string,
): Promise<any> {
  const resp = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      Accept: "application/json",
    },
  });
  if (!resp.ok) {
    throw new Error(`PostgREST ${resp.status}: ${await resp.text()}`);
  }
  return await resp.json();
}

interface ContractData {
  companyName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  businessType: string;
  countryName: string;
  countryCode: string;
  region: string;
  city: string;
  planName: string;
  payoutMethod: string;
  referralCode: string;
  approvedAt: string;
}

function generateContractHtml(d: ContractData): string {
  const payoutLabels: Record<string, string> = {
    moncash: "MonCash",
    natcash: "NatCash",
    paypal: "PayPal",
    wise: "Wise",
    mobile_money: "Mobile Money",
    bank_transfer: "Virement bancaire",
    other: "Autre",
  };
  const paymentLabel = payoutLabels[d.payoutMethod] || d.payoutMethod || "À définir";
  const date = new Date().toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Contrat WESd Systems - ${esc(d.companyName)}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; line-height: 1.6; color: #1f2937; max-width: 820px; margin: 0 auto; padding: 24px; background: #ffffff; }
  .brand { text-align: center; letter-spacing: 2px; font-size: 12px; color: #6b7280; text-transform: uppercase; }
  .contract-title { font-size: 24px; font-weight: bold; text-align: center; color: #111827; margin: 8px 0; }
  .subtitle { text-align: center; color: #4b5563; font-size: 14px; margin-bottom: 28px; }
  .section { margin-bottom: 26px; padding-bottom: 18px; border-bottom: 1px solid #e5e7eb; }
  .section-title { font-size: 16px; font-weight: bold; color: #111827; margin-bottom: 12px; }
  table.info { width: 100%; border-collapse: collapse; }
  table.info th, table.info td { text-align: left; padding: 8px 10px; border: 1px solid #e5e7eb; font-size: 14px; }
  table.info th { background: #f9fafb; width: 40%; font-weight: 600; }
  ul { margin: 8px 0 0 18px; padding: 0; }
  li { margin-bottom: 6px; font-size: 14px; }
  .signature { margin-top: 24px; font-size: 14px; }
  .line { border-bottom: 1px solid #111827; height: 34px; margin: 18px 0 6px; }
  .footer { margin-top: 36px; font-size: 12px; color: #6b7280; text-align: center; border-top: 1px solid #e5e7eb; padding-top: 16px; }
  .tag { display: inline-block; padding: 3px 8px; background: #ecfdf5; color: #047857; border-radius: 4px; font-size: 12px; font-weight: 600; }
</style>
</head>
<body>
  <div class="brand">WESd Systems SARL</div>
  <h1 class="contract-title">Contrat d'Utilisation</h1>
  <div class="subtitle">Entre <strong>${esc(d.companyName)}</strong> et <strong>WESd Systems SARL</strong></div>

  <div class="section">
    <div class="section-title">1. Informations de l'entreprise</div>
    <table class="info">
      <tr><th>Nom de l'entreprise</th><td>${esc(d.companyName)}</td></tr>
      <tr><th>Type d'activité</th><td>${esc(d.businessType)}</td></tr>
      <tr><th>Pays</th><td>${esc(d.countryName)} (${esc(d.countryCode)})</td></tr>
      <tr><th>Région / État</th><td>${esc(d.region)}</td></tr>
      <tr><th>Ville</th><td>${esc(d.city)}</td></tr>
    </table>
  </div>

  <div class="section">
    <div class="section-title">2. Coordonnées du signataire</div>
    <table class="info">
      <tr><th>Nom du contact</th><td>${esc(d.contactName)}</td></tr>
      <tr><th>Email</th><td>${esc(d.contactEmail)}</td></tr>
      <tr><th>Téléphone</th><td>${esc(d.contactPhone)}</td></tr>
    </table>
  </div>

  <div class="section">
    <div class="section-title">3. Abonnement et paiement</div>
    <table class="info">
      <tr><th>Plan sélectionné</th><td>${esc(d.planName)}</td></tr>
      <tr><th>Méthode de paiement</th><td>${paymentLabel}</td></tr>
      <tr><th>Code de parrainage</th><td>${esc(d.referralCode)}</td></tr>
      <tr><th>Statut</th><td><span class="tag">Approuvé par l'administration</span></td></tr>
    </table>
  </div>

  <div class="section">
    <div class="section-title">4. Conditions d'utilisation</div>
    <p style="font-size: 14px; margin: 0 0 8px;">En acceptant ce contrat, l'entreprise s'engage à :</p>
    <ul>
      <li>Utiliser la plateforme WESd Systems conformément aux conditions générales en vigueur.</li>
      <li>Respecter la politique de confidentialité des données clients et des données transactionnelles.</li>
      <li>Effectuer les paiements dus dans les délais impartis.</li>
      <li>Maintenir à jour les informations de l'entreprise sur la plateforme.</li>
      <li>Ne pas revendre, céder ou sous-licencier l'accès à la plateforme sans autorisation écrite.</li>
    </ul>
  </div>

  <div class="section">
    <div class="section-title">5. Clause de confidentialité</div>
    <p style="font-size: 14px; margin: 0;">
      Les parties s'engagent à garder confidentielles toutes les informations sensibles échangées
      dans le cadre de cette relation commerciale, incluant notamment les données clients, le chiffre
      d'affaires et les stratégies commerciales. Cette obligation demeure en vigueur pendant toute la
      durée du contrat et deux (2) ans après son terme.
    </p>
  </div>

  <div class="section">
    <div class="section-title">6. Signature électronique</div>
    <p style="font-size: 14px; margin: 0;">
      En signant ci-dessous, le représentant légal reconnaît avoir lu et compris l'intégralité des
      termes du présent contrat.
    </p>
    <div class="signature">
      <strong>Signature du représentant légal de ${esc(d.companyName)}</strong>
      <div class="line"></div>
      <div>Date : ${date}</div>
      <div style="margin-top: 16px;"><strong>Pour WESd Systems SARL</strong></div>
      <div class="line"></div>
      <div>Approuvé le ${esc(d.approvedAt)}</div>
    </div>
  </div>

  <div class="footer">
    <p>WESd Systems SARL — Plateforme de gestion commerciale pour petits et moyens commerces</p>
    <p>Support : support@wesdsystems.store — Tél : +509 31 96 6855</p>
    <p>Astuce : utilisez « Imprimer &gt; Enregistrer au format PDF » pour archiver ce contrat signé.</p>
  </div>
</body>
</html>`;
}

Deno.serve(async (req) => {
  const cors = corsHeadersFor(req.headers.get("Origin"));
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    let payload: { partnerId?: string; adminEmail?: string } = {};
    try {
      payload = await req.json();
    } catch {
      return json({ error: "Body JSON invalide" }, 400, cors);
    }
    const { partnerId } = payload;
    if (!partnerId) return json({ error: "Missing partnerId" }, 400, cors);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) {
      return json({ error: "Missing Supabase configuration" }, 500, cors);
    }

    // 1. Partenaire approuvé
    const partners = await rest(
      supabaseUrl,
      serviceKey,
      `partners?select=id,email,full_name,company_name,phone,whatsapp_number,country_name,country_code,region,city,department,partner_type,status,partner_tier_id,payout_method,referral_code,approved_at&id=eq.${encodeURIComponent(partnerId)}`,
    );
    const partner = Array.isArray(partners) ? partners[0] : null;
    if (!partner) return json({ error: "Partenaire introuvable" }, 404, cors);
    if (partner.status !== "approved") {
      return json({ error: "Partenaire non approuvé", status: partner.status }, 400, cors);
    }

    // 2. Plan (tier)
    let planName = "Standard";
    if (partner.partner_tier_id) {
      const tiers = await rest(
        supabaseUrl,
        serviceKey,
        `partner_tiers?select=name&id=eq.${encodeURIComponent(partner.partner_tier_id)}`,
      );
      if (Array.isArray(tiers) && tiers[0]?.name) planName = tiers[0].name;
    }

    // 3. Destinataires
    const adminEmails = new Set<string>();
    const envAdmin = (Deno.env.get("CONTRACT_ADMIN_EMAIL") || "").split(",").map((s) => s.trim()).filter(Boolean);
    envAdmin.forEach((e) => adminEmails.add(e));

    try {
      const config = await rest(supabaseUrl, serviceKey, `app_config?select=key,value&key=eq.contract_admin_email`);
      const configured = Array.isArray(config) ? config[0]?.value : null;
      if (configured) {
        String(configured).split(",").map((s) => s.trim()).filter(Boolean).forEach((e) => adminEmails.add(e));
      }
    } catch (_) { /* table optionnelle */ }

    if (adminEmails.size === 0) {
      try {
        const admins = await rest(
          supabaseUrl,
          serviceKey,
          `profiles?select=email&email=not.is.null&role=in.(super_admin,admin)`,
        );
        (Array.isArray(admins) ? admins : []).forEach((a: any) => a.email && adminEmails.add(a.email));
      } catch (_) { /* ignore */ }
    }
    if (adminEmails.size === 0 && payload.adminEmail) adminEmails.add(payload.adminEmail);

    const partnerEmail = partner.email || null;
    if (!partnerEmail && adminEmails.size === 0) {
      return json({ error: "Aucun destinataire (ni admin ni partenaire)" }, 400, cors);
    }

    const contractData: ContractData = {
      companyName: partner.company_name || partner.full_name || "Entreprise partenaire",
      contactName: partner.full_name || partner.company_name || "—",
      contactEmail: partnerEmail || "—",
      contactPhone: partner.whatsapp_number || partner.phone || "—",
      businessType: partner.partner_type || "Partenaire commercial",
      countryName: partner.country_name || "Haïti",
      countryCode: (partner.country_code || "HT").toUpperCase(),
      region: partner.region || partner.department || "—",
      city: partner.city || "—",
      planName,
      payoutMethod: partner.payout_method || "",
      referralCode: partner.referral_code || "—",
      approvedAt: partner.approved_at
        ? new Date(partner.approved_at).toLocaleDateString("fr-FR")
        : new Date().toLocaleDateString("fr-FR"),
    };

    const html = generateContractHtml(contractData);
    const subject = `Contrat WESd Systems — ${contractData.companyName} — Approuvé`;

    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL");
    if (!resendApiKey || !fromEmail) {
      return json({ error: "Missing Resend configuration (RESEND_API_KEY or RESEND_FROM_EMAIL)" }, 500, cors);
    }

    const send = async (to: string, isAdminCopy: boolean) => {
      const resp = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [to],
          subject: isAdminCopy ? `${subject} [copie administration]` : subject,
          html,
        }),
      });
      const text = await resp.text();
      let parsed: any = null;
      try { parsed = JSON.parse(text); } catch (_) { /* texte brut */ }
      return { to, ok: resp.ok, status: resp.status, id: parsed?.id ?? null, error: resp.ok ? null : text };
    };

    const results = [];
    for (const admin of adminEmails) {
      if (partnerEmail && admin.toLowerCase() === partnerEmail.toLowerCase()) continue;
      results.push(await send(admin, true));
    }
    if (partnerEmail) results.push(await send(partnerEmail, false));

    const sent = results.filter((r) => r.ok).map((r) => r.to);
    const failed = results.filter((r) => !r.ok);

    return json(
      {
        success: failed.length === 0,
        sent,
        failed,
        partner: { id: partner.id, email: partnerEmail, plan: planName },
        message: `${sent.length} email(s) de contrat envoyé(s)`,
      },
      failed.length === 0 ? 200 : 502,
      cors,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected error";
    console.error("contract-email error:", message);
    return json({ error: message }, 500, cors);
  }
});
