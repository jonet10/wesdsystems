/**
 * Supabase Edge Function: whatsapp-send
 * -----------------------------------------------------------------------------
 * Passerelle serveur entre WESD Systems et OpenWA Central
 * (https://openwa-central-147-224-142-108.sslip.io ou votre instance).
 *
 * Pourquoi ce proxy ?
 *   - OpenWA Central n'expose pas d'en-têtes CORS : un appel direct depuis le
 *     navigateur serait bloqué.
 *   - Le jeton d'application OpenWA reste côté serveur (secret Supabase),
 *     jamais exposé au navigateur.
 *
 * Actions (POST JSON) :
 *   { action: "send", recipient: "509xxxxxxxx", message: "...", businessId? }
 *   { action: "status" }
 *   { action: "session-status", businessId }
 *   { action: "session-connect", businessId }
 *   { action: "session-disconnect", businessId }
 *   { action: "health" }
 *
 * Multi-sessions :
 *   Chaque entreprise peut avoir sa propre session WhatsApp (nom dérivé de son
 *   business_id ou stocké dans pharmacy_whatsapp_settings.session_name).
 *   La session utilisée pour un envoi est TOUJOURS relue en base côté serveur
 *   quand `businessId` est fourni : le navigateur ne peut pas choisir la
 *   session d'une autre entreprise.
 *
 * Contrat côté passerelle OpenWA Central (à implémenter dans le gateway) :
 *   POST /api/whatsapp/sessions                  { name }        créer/assurer
 *   POST /api/whatsapp/sessions/:name/start                      démarrer
 *   GET  /api/whatsapp/sessions/:name                            statut
 *   GET  /api/whatsapp/sessions/:name/qr                         QR (data URL)
 *   POST /api/whatsapp/sessions/:name/logout                     déconnecter
 *   POST /api/whatsapp/send-message              { session, chatId, text }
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

const SESSION_RE = /^[A-Za-z0-9-]{3,50}$/;

const normalizeGatewayUrl = (value: string) => {
  const url = (value || "").trim().replace(/\/$/, "");
  if (!url || url === "default") return "http://localhost:3000";
  return url;
};

const isCentralGateway = (url: string) => /openwa-central|\.fly\.dev/i.test(url);

/** Nom de session dérivé de l'entreprise (stable et non devinable à l'usage). */
const derivedSessionName = (businessId: string) =>
  `wesd-${businessId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 20)}`;

const platformSessionName = (config: Record<string, string>, baseUrl: string) => {
  const raw = String(config.whatsapp_global_session_name || "").trim();
  if (!raw || raw === "default") {
    // La passerelle historique utilise « central » ; l'ancienne passerelle
    // locale utilise « default ».
    return isCentralGateway(baseUrl) ? "central" : "default";
  }
  return raw;
};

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

/* ── Accès base (service role) ─────────────────────────────────────────────── */

async function sbGet(path: string): Promise<any[]> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    },
  });
  if (!response.ok) return [];
  const data = await response.json().catch(() => []);
  return Array.isArray(data) ? data : [];
}

async function sbWrite(path: string, method: string, payload: unknown) {
  await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify(payload),
  }).catch(() => null);
}

/** Vérifie que l'utilisateur peut gérer le WhatsApp de cette entreprise. */
async function canManageBusiness(
  userId: string,
  businessId: string,
): Promise<boolean> {
  const profiles = await sbGet(
    `profiles?id=eq.${encodeURIComponent(userId)}&select=business_id,role,role_normalized`,
  );
  const profile = profiles[0];
  const role = String(profile?.role_normalized || profile?.role || "").toLowerCase();
  if (role === "super_admin") return true;
  if (profile?.business_id && profile.business_id === businessId) return true;

  const businesses = await sbGet(
    `businesses?id=eq.${encodeURIComponent(businessId)}&select=owner_id`,
  );
  return businesses[0]?.owner_id === userId;
}

interface BusinessWhatsAppSettings {
  enabled?: boolean;
  provider?: string;
  api_url?: string;
  session_name?: string;
  session_status?: string;
  connected_phone?: string | null;
  session_connected_at?: string | null;
  owner_phone?: string | null;
}

async function loadBusinessSettings(
  businessId: string,
): Promise<BusinessWhatsAppSettings | null> {
  const rows = await sbGet(
    `pharmacy_whatsapp_settings?business_id=eq.${encodeURIComponent(businessId)}&select=*`,
  );
  return rows[0] || null;
}

/** Session dédiée de l'entreprise (la valeur en base fait foi). */
function resolveBusinessSession(
  settings: BusinessWhatsAppSettings | null,
  businessId: string,
): string {
  const raw = String(settings?.session_name || "").trim();
  if (raw && raw !== "default" && SESSION_RE.test(raw)) return raw;
  return derivedSessionName(businessId);
}

/**
 * Session réellement utilisée pour un ENVOI.
 * Tant que l'entreprise n'a pas connecté son propre numéro (session prête),
 * on retombe sur la session de la plateforme : aucun envoi ne casse.
 */
function resolveSendSession(
  settings: BusinessWhatsAppSettings | null,
  businessId: string,
  config: Record<string, string>,
  baseUrl: string,
): string {
  const raw = String(settings?.session_name || "").trim();
  if (
    settings?.session_status === "ready" &&
    raw &&
    raw !== "default" &&
    SESSION_RE.test(raw)
  ) {
    return raw;
  }
  return platformSessionName(config, baseUrl);
}

/** Enregistre l'état de connexion dans pharmacy_whatsapp_settings. */
async function saveSessionState(
  businessId: string,
  sessionName: string,
  session: any,
  gatewayStatus: string | null,
) {
  const status = String(session?.status || gatewayStatus || "disconnected");
  const payload: Record<string, unknown> = {
    business_id: businessId,
    session_name: sessionName,
    session_status: status,
  };
  if (session?.phone) payload.connected_phone = String(session.phone);
  if (status === "ready") payload.session_connected_at = new Date().toISOString();
  await sbWrite(
    "pharmacy_whatsapp_settings?on_conflict=business_id",
    "POST",
    payload,
  );
}

/* ── Appels passerelle ───────────────────────────────────────────────────── */

interface GatewayResult {
  status: number;
  data: any;
  error?: string;
}

async function gatewayRequest(
  baseUrl: string,
  appToken: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<GatewayResult> {
  try {
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${appToken}`,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await response.json().catch(() => null);
    return { status: response.status, data };
  } catch (error) {
    return { status: 0, data: null, error: (error as Error).message };
  }
}

const MULTI_SESSION_REQUIRED = {
  success: false,
  errorMessage:
    "La passerelle WhatsApp ne gère pas encore plusieurs sessions. Mettez à jour OpenWA Central " +
    "(routes /api/whatsapp/sessions/:name) pour activer un numéro par entreprise.",
};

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

    // ── Statut ──────────────────────────────────────────────────────────────
    if (action === "status" || action === "session-status") {
      const businessId = String(body.businessId || "").trim();
      let sessionName = platformSessionName(config, baseUrl);
      let settings: BusinessWhatsAppSettings | null = null;

      if (businessId) {
        if (!(await canManageBusiness(userId, businessId))) {
          return json(
            { success: false, errorMessage: "Accès non autorisé à cette entreprise." },
            403,
            cors,
          );
        }
        settings = await loadBusinessSettings(businessId);
        sessionName = resolveBusinessSession(settings, businessId);
        const perSession = await gatewayRequest(
          baseUrl,
          appToken,
          "GET",
          `/api/whatsapp/sessions/${encodeURIComponent(sessionName)}`,
        );
        // 405 = la passerelle n'expose pas les routes multi-sessions ;
        // 404 = la session n'a pas encore été créée (cas normal avant le premier
        //       clic sur « Connecter mon WhatsApp »), pas une incompatibilité.
        if (perSession.status === 405) {
          return json(
            {
              ...MULTI_SESSION_REQUIRED,
              sessionName,
              session: null,
              prete: false,
              status: settings?.session_status || "disconnected",
            },
            200,
            cors,
          );
        }
        if (perSession.status === 404) {
          return json(
            {
              success: true,
              sessionName,
              session: null,
              prete: false,
              status: settings?.session_status || "disconnected",
              connectedPhone: settings?.connected_phone ?? null,
              openwa: "up",
            },
            200,
            cors,
          );
        }
        if (perSession.error) {
          return json(
            { success: false, errorMessage: `Passerelle injoignable : ${perSession.error}`, sessionName },
            200,
            cors,
          );
        }
        const session = perSession.data?.session ?? null;
        await saveSessionState(businessId, sessionName, session, perSession.data?.status ?? null);
        return json(
          {
            success: perSession.status < 400,
            sessionName,
            session,
            prete: session?.status === "ready" || perSession.data?.prete === true,
            status: session?.status ?? perSession.data?.status ?? settings?.session_status ?? null,
            connectedPhone: session?.phone ?? settings?.connected_phone ?? null,
            openwa: perSession.data?.openwa ?? null,
          },
          200,
          cors,
        );
      }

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
            sessionName,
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

    // ── Connexion / QR d'une session d'entreprise ───────────────────────────
    if (action === "session-connect" || action === "session-qr") {
      const businessId = String(body.businessId || "").trim();
      let sessionName = platformSessionName(config, baseUrl);

      if (businessId) {
        if (!(await canManageBusiness(userId, businessId))) {
          return json(
            { success: false, errorMessage: "Accès non autorisé à cette entreprise." },
            403,
            cors,
          );
        }
        const settings = await loadBusinessSettings(businessId);
        sessionName = resolveBusinessSession(settings, businessId);
      } else {
        // Global/platform session: only super admin
        const { data: prof } = await admin
          .from("profiles")
          .select("role")
          .eq("id", userId)
          .maybeSingle();
        const role = String((prof as any)?.role || "");
        if (role !== "super_admin") {
          return json(
            { success: false, errorMessage: "Accès non autorisé. Session globale réservée au super administrateur." },
            403,
            cors,
          );
        }
      }

      // 1) Créer/assurer la session nommée.
      const ensured = await gatewayRequest(
        baseUrl,
        appToken,
        "POST",
        "/api/whatsapp/sessions",
        { name: sessionName },
      );
      if (ensured.status === 404 || ensured.status === 405) {
        return json({ ...MULTI_SESSION_REQUIRED, sessionName }, 200, cors);
      }
      if (ensured.status >= 500) {
        return json(
          {
            success: false,
            errorMessage:
              ensured.data?.error?.message ||
              `Impossible de créer la session WhatsApp (HTTP ${ensured.status}).`,
            sessionName,
          },
          200,
          cors,
        );
      }

      // 2) Démarrer la session si nécessaire (400 = déjà démarrée, sans gravité).
      await gatewayRequest(
        baseUrl,
        appToken,
        "POST",
        `/api/whatsapp/sessions/${encodeURIComponent(sessionName)}/start`,
      );

      // 3) Lire le QR et le statut.
      const [qrResponse, stateResponse] = await Promise.all([
        gatewayRequest(
          baseUrl,
          appToken,
          "GET",
          `/api/whatsapp/sessions/${encodeURIComponent(sessionName)}/qr`,
        ),
        gatewayRequest(
          baseUrl,
          appToken,
          "GET",
          `/api/whatsapp/sessions/${encodeURIComponent(sessionName)}`,
        ),
      ]);

      if ((qrResponse.status === 404 || qrResponse.status === 405) &&
          (stateResponse.status === 404 || stateResponse.status === 405)) {
        return json({ ...MULTI_SESSION_REQUIRED, sessionName }, 200, cors);
      }

      const session = stateResponse.data?.session ?? null;
      const status = session?.status ?? stateResponse.data?.status ?? qrResponse.data?.status ?? null;
      if (businessId) {
        await saveSessionState(businessId, sessionName, session, status);
      }

      return json(
        {
          success: qrResponse.status < 400 || stateResponse.status < 400,
          sessionName,
          session,
          status,
          prete: status === "ready",
          qrCode: qrResponse.data?.qrCode ?? null,
          connectedPhone: session?.phone ?? null,
          errorMessage:
            qrResponse.error || stateResponse.error
              ? `Passerelle injoignable : ${qrResponse.error || stateResponse.error}`
              : undefined,
        },
        200,
        cors,
      );
    }

    // ── Déconnexion d'une session (entreprise ou globale superadmin) ────────
    if (action === "session-disconnect") {
      const businessId = String(body.businessId || "").trim();
      let sessionName = platformSessionName(config, baseUrl);

      if (businessId) {
        if (!(await canManageBusiness(userId, businessId))) {
          return json(
            { success: false, errorMessage: "Accès non autorisé à cette entreprise." },
            403,
            cors,
          );
        }
        const settings = await loadBusinessSettings(businessId);
        sessionName = resolveBusinessSession(settings, businessId);
      } else {
        const { data: prof } = await admin
          .from("profiles")
          .select("role")
          .eq("id", userId)
          .maybeSingle();
        const role = String((prof as any)?.role || "");
        if (role !== "super_admin") {
          return json(
            { success: false, errorMessage: "Accès non autorisé. Session globale réservée au super administrateur." },
            403,
            cors,
          );
        }
      }
      const result = await gatewayRequest(
        baseUrl,
        appToken,
        "POST",
        `/api/whatsapp/sessions/${encodeURIComponent(sessionName)}/logout`,
      );

      await sbWrite(
        "pharmacy_whatsapp_settings?on_conflict=business_id",
        "POST",
        {
          business_id: businessId,
          session_name: sessionName,
          session_status: "disconnected",
          connected_phone: null,
          session_connected_at: null,
        },
      );

      if (result.status === 404 || result.status === 405) {
        return json({ ...MULTI_SESSION_REQUIRED, sessionName }, 200, cors);
      }
      return json(
        {
          success: result.status < 400,
          sessionName,
          errorMessage:
            result.status >= 400
              ? result.data?.error?.message || `HTTP ${result.status}`
              : undefined,
        },
        200,
        cors,
      );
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

    // Session : relue en base quand businessId est fourni (jamais celle du client).
    const businessId = String(body.businessId || "").trim();
    let session: string;
    let businessSettings: BusinessWhatsAppSettings | null = null;
    if (businessId) {
      if (!(await canManageBusiness(userId, businessId))) {
        return json(
          { success: false, errorMessage: "Accès non autorisé à cette entreprise." },
          403,
          cors,
        );
      }
      businessSettings = await loadBusinessSettings(businessId);
      session = resolveSendSession(businessSettings, businessId, config, baseUrl);
    } else if (isCentralGateway(baseUrl)) {
      session = platformSessionName(config, baseUrl);
    } else {
      session = String(body.session || "default");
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
          session,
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
          session,
        }),
      });
    }

    const data = await response.json().catch(() => null);
    if (!response.ok) {
      return json(
        {
          success: false,
          session,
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

    return json({ success: true, session, gateway: data }, 200, cors);
  } catch (error) {
    console.error("[whatsapp-send] Erreur:", error);
    return json(
      { success: false, errorMessage: (error as Error).message || "Erreur inattendue." },
      500,
      cors,
    );
  }
});
