/**
 * Supabase Edge Function: webhook-events
 * -----------------------------------------------------------------------------
 * Point d'entrée unique pour les webhooks sortants/entrants Zapier & Make.
 *
 * URL de base :
 *   https://<project-ref>.supabase.co/functions/v1/webhook-events
 *
 * Sous-chemins supportés (query string acceptée) :
 *   /partner        ?event=partner.created&entity_id=<id>
 *   /subscription   ?event=subscription.updated&entity_id=<business_id>
 *   /payout         ?event=payout.requested&entity_id=<payout_id>
 *   /health         (GET) -> statut
 *
 * Sécurité :
 *   - Si le secret WEBHOOK_SECRET est configuré, chaque requête doit fournir
 *     l'en-tête  X-Webhook-Signature: <hex HMAC-SHA256(body, WEBHOOK_SECRET)>
 *     (les préfixes "sha256=" ou "sha256:" sont tolérés).
 *   - Si WEBHOOK_SECRET est absent, la vérification est ignorée (non recommandé
 *     en production).
 *
 * Déploiement (endpoint public, sans JWT) :
 *   supabase functions deploy webhook-events --no-verify-jwt
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ✅ Lecture du secretpuisée depuis app_config Supabase (source de vérité)
async function loadWebhookSecret(): Promise<string> {
  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    const { data } = await supabase
      .from("app_config")
      .select("value")
      .eq("key", "webhook_secret")
      .single();
    if (data && data.value) return data.value;
  } catch (e) {
    console.warn("[Webhook] Impossible de lire webhook_secret depuis app_config, utilisation de l'env:", e);
  }
  return (Deno.env.get("WEBHOOK_SECRET") || "").trim();
}

const WEBHOOK_SECRET = await loadWebhookSecret();

const getCorsHeaders = (origin: string | null) => {
  const configured = (Deno.env.get("ALLOWED_ORIGINS") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allowOrigin = configured.length > 0
    ? (origin && configured.includes(origin) ? origin : configured[0])
    : origin || "*";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type, x-webhook-signature",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    Vary: "Origin",
  };
};

const json = (data: unknown, status: number, cors: Record<string, string>) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

/** HMAC-SHA256 en hexadécimal via Web Crypto (compatible Deno). */
async function hmacSha256Hex(body: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(body));
  return Array.from(new Uint8Array(signature))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

interface ZapierPayload {
  event: string;
  data: Record<string, unknown>;
  timestamp: number;
}

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req.headers.get("Origin"));

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);

    // Détermine le sous-chemin après "/webhook-events"
    const marker = "/webhook-events";
    const markerIndex = url.pathname.indexOf(marker);
    const subPath = (markerIndex >= 0
      ? url.pathname.slice(markerIndex + marker.length)
      : url.pathname)
      .replace(/^\/+/, "")
      .replace(/\/+$/, "");

    // Health check
    if (req.method === "GET" && (subPath === "" || subPath === "health")) {
      return json(
        {
          status: "ok",
          message: "Webhook endpoint actif",
          signatureRequired: Boolean(WEBHOOK_SECRET),
        },
        200,
        corsHeaders,
      );
    }

    // Lecture du corps brut UNE seule fois (nécessaire pour la signature)
    const rawBody = req.method === "GET" ? "" : await req.text();

    // Vérification de la signature HMAC (optionnelle)
    if (WEBHOOK_SECRET) {
      const headerSig = req.headers.get("x-webhook-signature") || "";
      const provided = headerSig
        .replace(/^sha256=/i, "")
        .replace(/^sha256:/i, "")
        .trim()
        .toLowerCase();
      const expected = await hmacSha256Hex(rawBody, WEBHOOK_SECRET);
      if (!provided || provided !== expected) {
        return json({ error: "Signature invalide" }, 401, corsHeaders);
      }
    }

    const eventType =
      url.searchParams.get("event") || (subPath ? `${subPath}.event` : "unknown");
    const entityId =
      url.searchParams.get("entity_id") || url.searchParams.get("id") || "";

    const payload: ZapierPayload = {
      event: eventType,
      data: {},
      timestamp: Date.now(),
    };

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const supabase = supabaseUrl && serviceRoleKey
      ? createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } })
      : null;

    if (!supabase) {
      return json(
        { error: "Configuration Supabase incomplète (SUPABASE_URL / SERVICE_ROLE_KEY)." },
        500,
        corsHeaders,
      );
    }

    if (subPath.includes("partner")) {
      try {
        const { data: partner } = await supabase
          .from("partners")
          .select(
            "id, display_name, full_name, email, phone, status, partner_type, company_name, created_at",
          )
          .eq("id", entityId)
          .maybeSingle();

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

    if (subPath.includes("subscription")) {
      try {
        const { data: sub } = await supabase
          .from("business_subscriptions")
          .select(
            "business_id, plan_id, status, price_snapshot, start_date, end_date, billing_cycle",
          )
          .eq("business_id", entityId)
          .maybeSingle();

        if (sub) {
          const { data: business } = await supabase
            .from("businesses")
            .select("name, status, plan_id")
            .eq("id", sub.business_id)
            .maybeSingle();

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

    if (subPath.includes("payout")) {
      try {
        const { data: payout } = await supabase
          .from("partner_payout_requests")
          .select("id, partner_id, requested_amount, status, requested_at, note")
          .eq("id", entityId)
          .maybeSingle();

        if (payout) {
          const { data: partner } = await supabase
            .from("partners")
            .select("display_name")
            .eq("id", payout.partner_id)
            .maybeSingle();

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

    return json({ success: true, payload }, 200, corsHeaders);
  } catch (err) {
    console.error("[Webhook] Erreur générale :", err);
    return json({ error: (err as Error).message }, 500, corsHeaders);
  }
});
