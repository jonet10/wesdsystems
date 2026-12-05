import { serve } from "@hono/node-server";
import { Hono } from "hono";

const app = new Hono();

// Configurations webhook - ces URLs sont publiques mais sécurisées par un secret partagé
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || "wesd_webhook_secret_2026";
const PUBLIC_URL = process.env.PUBLIC_URL || "https://wesdsystems.store";

interface WebhookEvent {
  id: string;
  type: string;
  entity: "partner" | "subscription" | "payout" | "manual_payment" | "business";
  entity_id: string;
  metadata: Record<string, string>;
  occurred_at: string;
}

interface ZapierPayload {
  event: string;
  data: Record<string, any>;
  timestamp: number;
}

/**
 * Point de terminaison unique pour tous les webhooks.
 * Les clients Zapier/Make configurent ce URL + un secret partagé.
 * Le payload inclut suffisamment de métadonnées pour que le client puisse
 * déterminer quoi faire ensuite.
 */
app.all("/api/webhooks/*", async (c) => {
  try {
    const path = c.req.path.replace("/api/webhooks/", "");
    const url = new URL(c.req.url);

    // Vérification du secret (optionnel mais recommandé)
    const signature = c.req.header("X-Webhook-Signature");
    const authHeader = c.req.header("Authorization");

    if (WEBHOOK_SECRET) {
      const expectedSig = await computeHmacSignature(c.req.body, WEBHOOK_SECRET);
      if (signature !== expectedSig) {
        return c.json({ error: "Signature invalide" }, 401);
      }
    }

    // Extraction des paramètres de la query string (pour Make)
    const eventType = url.searchParams.get("event") || path;
    const entityId = url.searchParams.get("entity_id") || "";

    // Construction du payload standardisé
    const payload: ZapierPayload = {
      event: eventType,
      data: {},
      timestamp: Date.now(),
    };

    // Enrichir les données selon le type d'événement
    if (path.includes("partner")) {
      // Récupérer les infos partenaire
      const partnerId = entityId || url.searchParams.get("id") || "";
      try {
        const { data: partner } = await supabase.from("partners").select(
          "id, display_name, full_name, email, phone, status, partner_type, company_name, created_at"
        ).eq("id", partnerId).maybeSingle();

        if (partner) {
          payload.data = {
            partner_id: partner.id,
            partner_name: partner.display_name || partner.full_name || "Non nommé",
            partner_email: partner.email || "",
            partner_type: partner.partner_type || "Non défini",
            company_name: partner.company_name || "",
            partner_status: partner.status,
            partner_created_at: partner.created_at,
          };
        }
      } catch (err) {
        console.error("[Webhook] Erreur partenaire :", err);
      }
    }

    if (path.includes("subscription")) {
      const subId = entityId || url.searchParams.get("id") || "";
      try {
        const { data: sub } = await supabase.from("business_subscriptions").select(
          "business_id, plan_id, status, price_snapshot, start_date, end_date, billing_cycle"
        ).eq("business_id", subId).maybeSingle();

        if (sub) {
          const { data: business } = await supabase.from("businesses").select("name, status, plan_id").eq("id", sub.business_id).maybeSingle();

          payload.data = {
            subscription_id: sub.business_id,
            business_name: business?.name || "Inconnu",
            subscription_status: sub.status,
            plan_id: sub.plan_id,
            monthly_price: sub.price_snapshot || 0,
            billing_cycle: sub.billing_cycle || "monthly",
            subscription_start: sub.start_date,
            subscription_end: sub.end_date,
          };
        }
      } catch (err) {
        console.error("[Webhook] Erreur abonnement :", err);
      }
    }

    if (path.includes("payout")) {
      const payoutId = entityId || url.searchParams.get("id") || "";
      try {
        const { data: payout } = await supabase.from("partner_payout_requests").select(
          "id, partner_id, requested_amount, status, requested_at, note"
        ).eq("id", payoutId).maybeSingle();

        if (payout) {
          const { data: partner } = await supabase.from("partners").select("display_name").eq("id", payout.partner_id).maybeSingle();

          payload.data = {
            payout_id: payout.id,
            partner_name: partner?.display_name || "Inconnu",
            requested_amount: payout.requested_amount,
            payout_status: payout.status,
            requested_at: payout.requested_at,
            payout_note: payout.note || "",
          };
        }
      } catch (err) {
        console.error("[Webhook] Erreur payout :", err);
      }
    }

    // Réponse success — Zapier/Make peuvent maintenant traiter ce payload
    return c.json({ success: true, payload });
  } catch (err: any) {
    console.error("[Webhook] Erreur générale :", err);
    return c.json({ error: err.message }, 500);
  }
});

// Fonction helper : HMAC SHA256 pour la signature des webhooks
async function computeHmacSignature(body: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(body);
  const key = encoder.encode(secret);
  const hash = await crypto.subtle.digest(
    "SHA-256",
    key,
    data
  );
  return Array.from(new Uint8(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// Health check
app.get("/api/webhooks/health", (c) => {
  return c.json({ status: "ok", message: "Webhook endpoint actif" });
});

serve({ port: Deno.env.get("PORT") || 5000 }, app);