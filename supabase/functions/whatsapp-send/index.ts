/**
 * Supabase Edge Function: whatsapp-send
 * -----------------------------------------------------------------------------
 * Passerelle serveur entre WESD Systems et OpenWA Central
 * (https://openwa-central.fly.dev).
 *
 * Pourquoi ce proxy ?
 *   - OpenWA Central n'expose pas d'en-têtes CORS : un appel direct depuis le
 *     navigateur serait bloqué.
 *   - Le jeton d'application OpenWA reste côté serveur (secret Supabase),
 *     jamais exposé au navigateur.
 *
 * Actions (POST JSON) :
 *   { action: "send", recipient: "509xxxxxxxx", message: "..." }
 *   { action: "status" }
 *   { action: "health" }
 *
 * Sécurité :
 *   - JWT Supabase obligatoire (verify_jwt = true).
 *   - Jeton OpenWA lu depuis le secret OPENWA_APP_TOKEN (recommandé) ou, à
 *     défaut, depuis app_config.whatsapp_global_api_key.
 */

const corsHeaders = (origin: string | null) => {
  // On renvoie l'origine appelante : l'authentification se fait par JWT
  // (aucun cookie), donc pas de risque CSRF et aucun blocage www/apex.
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
};

const json = (data: unknown, status: number, cors: Record<string, string>) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const SUPABASE_URL = (Deno.env.get("SUPABASE_URL") || "").replace(/\/$/, "");
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";

const normalizeGatewayUrl = (value: string) => {
  const url = (value || "").trim().replace(/\/$/, "");
  if (!url || url === "default") return "http://localhost:3000";
  return url;
};

const isCentralGateway = (url: string) => /openwa-central|\.fly\.dev/i.test(url);

async function loadConfig(): Promise<Record<string, string>> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/app_config?select=key,value`,
    {
      headers: {
        apikey: SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      },
    },
  );
  if (!response.ok) {
    throw new Error(`Lecture app_config impossible (HTTP ${response.status})`);
  }
  const rows = (await response.json()) as Array<{ key: string; value: string }>;
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}

async function verifyUser(token: string): Promise<string | null> {
  if (!token) return null;
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: ANON_KEY || SERVICE_ROLE_KEY,
    },
  });
  if (!response.ok) return null;
  const user = await response.json().catch(() => null);
  return user?.id ? String(user.id) : null;
}

function resolveAppToken(config: Record<string, string>): string {
  const fromSecret = (Deno.env.get("OPENWA_APP_TOKEN") || "").trim();
  if (fromSecret) return fromSecret;
  const fromConfig = (config.whatsapp_global_api_key || "").trim();
  return fromConfig === "default" ? "" : fromConfig;
}

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get("origin"));

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: cors });
  }
  if (req.method !== "POST") {
    return json({ success: false, errorMessage: "Méthode non autorisée." }, 405, cors);
  }

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const callerToken = authHeader.replace(/^Bearer\s+/i, "").trim();
    const userId = await verifyUser(callerToken);
    if (!userId) {
      return json({ success: false, errorMessage: "Session invalide ou expirée." }, 401, cors);
    }

    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "send");

    const config = await loadConfig();
    if (config.whatsapp_global_enabled === "false") {
      return json(
        { success: false, errorMessage: "WhatsApp est désactivé sur la plateforme." },
        200,
        cors,
      );
    }

    const baseUrl = normalizeGatewayUrl(config.whatsapp_global_api_url || "");
    const appToken = resolveAppToken(config);

    // ── Santé de la passerelle (endpoint public, sans jeton) ────────────────
    if (action === "health") {
      try {
        const response = await fetch(`${baseUrl}/api/health`);
        const data = await response.json().catch(() => null);
        return json({ success: response.ok, health: data }, 200, cors);
      } catch (error) {
        return json(
          { success: false, errorMessage: `Passerelle injoignable : ${(error as Error).message}` },
          200,
          cors,
        );
      }
    }

    if (!appToken) {
      return json(
        {
          success: false,
          errorMessage:
            "Jeton d'application OpenWA manquant. Ajoutez le secret OPENWA_APP_TOKEN dans Supabase.",
        },
        200,
        cors,
      );
    }

    // ── Statut de la session (permission status) ────────────────────────────
    if (action === "status") {
      try {
        const [healthResponse, statusResponse] = await Promise.all([
          fetch(`${baseUrl}/api/health`).catch(() => null),
          fetch(`${baseUrl}/api/whatsapp/status`, {
            headers: { Authorization: `Bearer ${appToken}` },
          }),
        ]);

        const health = healthResponse?.ok
          ? await healthResponse.json().catch(() => null)
          : null;
        const statusData = statusResponse?.ok
          ? await statusResponse.json().catch(() => null)
          : null;

        return json(
          {
            success: Boolean(healthResponse?.ok || statusResponse?.ok),
            health,
            session: statusData?.session ?? null,
            prete: statusData?.prete === true,
            status: statusData?.status ?? null,
            openwa: statusData?.openwa ?? health?.checks?.openwa ?? null,
            statusHttp: statusResponse?.status ?? null,
          },
          200,
          cors,
        );
      } catch (error) {
        return json(
          { success: false, errorMessage: `Passerelle injoignable : ${(error as Error).message}` },
          200,
          cors,
        );
      }
    }

    // ── Envoi d'un message texte ────────────────────────────────────────────
    const rawRecipient = String(body.recipient || "").replace(/\D/g, "");
    // Les numéros locaux haïtiens à 8 chiffres sont préfixés par 509.
    const recipient = rawRecipient.length === 8 ? `509${rawRecipient}` : rawRecipient;
    const message = String(body.message || "").slice(0, 4096);

    if (recipient.length < 8 || recipient.length > 15) {
      return json(
        { success: false, errorMessage: "Numéro WhatsApp invalide (8 à 15 chiffres attendus)." },
        200,
        cors,
      );
    }
    if (!message) {
      return json({ success: false, errorMessage: "Message vide." }, 200, cors);
    }

    let response: Response;
    if (isCentralGateway(baseUrl)) {
      response = await fetch(`${baseUrl}/api/whatsapp/send-message`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${appToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          chatId: `${recipient}@c.us`,
          text: message,
        }),
      });
    } else {
      // Ancienne passerelle locale (compatibilité).
      response = await fetch(`${baseUrl}/sendMessage`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${appToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phone: recipient,
          message,
          session: String(body.session || "default"),
        }),
      });
    }

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      return json(
        {
          success: false,
          errorMessage:
            data?.error?.message ||
            data?.errorMessage ||
            `La passerelle a répondu HTTP ${response.status}.`,
          gateway: data,
        },
        200,
        cors,
      );
    }

    return json({ success: true, gateway: data }, 200, cors);
  } catch (error) {
    console.error("[whatsapp-send] Erreur:", error);
    return json(
      { success: false, errorMessage: (error as Error).message || "Erreur inattendue." },
      500,
      cors,
    );
  }
});
