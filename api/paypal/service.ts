import { apiSupabase } from "../supabase.js";

/**
 * PayPal REST helpers for subscription checkout.
 *
 * - The client id is public and lives in `app_config`.
 * - The client secret is NEVER exposed to the browser: it is read from the
 *   server-only `app_secrets` table through the `get_app_secret` RPC (service
 *   role), with `PAYPAL_CLIENT_SECRET` as a local-development fallback.
 */

const PAYPAL_FETCH_TIMEOUT_MS = 30000;
const CREDENTIAL_CACHE_MS = 60_000;
const TOKEN_SAFETY_MARGIN_MS = 60_000;

// Public fallback, mirrors PAYPAL_DEFAULT_SETTINGS on the client.
const DEFAULT_PAYPAL_CLIENT_ID =
  "BAA0xs6Ki9toPQxWLA3M4QXzioqI_W8VVuxkSaOz7jzecH15wNex1LgLbBFSHQUSfzcf6oez3WAuyGJfQ4";

export type PayPalMode = "sandbox" | "live";

export type PayPalCredentials = {
  mode: PayPalMode;
  clientId: string;
  baseUrl: string;
};

let cachedCredentials: { value: PayPalCredentials; expiresAt: number } | null = null;
let cachedToken: { value: string; expiresAt: number } | null = null;

const fetchWithTimeout = async (url: string, init: RequestInit): Promise<Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PAYPAL_FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

const readErrorPayload = async (response: Response): Promise<string> => {
  try {
    const text = await response.text();
    try {
      const parsed = JSON.parse(text);
      const detail =
        parsed?.details?.[0]?.description ||
        parsed?.details?.[0]?.issue ||
        parsed?.message ||
        parsed?.error_description ||
        parsed?.name;
      if (detail) return String(detail);
    } catch {
      // Not JSON: fall through to the raw body.
    }
    return text.slice(0, 300);
  } catch {
    return "";
  }
};

const loadPublicConfig = async (): Promise<Record<string, string>> => {
  const { data, error } = await apiSupabase.from("app_config").select("key, value");
  if (error) {
    throw new Error(`Configuration PayPal inaccessible : ${error.message}`);
  }
  return Object.fromEntries(
    ((data || []) as Array<{ key: string; value: string | null }>).map((row) => [row.key, row.value ?? ""])
  );
};

const resolveClientSecret = async (): Promise<string> => {
  const fromEnv = (process.env.PAYPAL_CLIENT_SECRET || "").trim();
  if (fromEnv) return fromEnv;

  let secret = "";
  let rpcFailure: string | null = null;
  try {
    const { data, error } = await apiSupabase.rpc("get_app_secret", {
      p_key: "paypal_client_secret",
    });
    if (error) throw new Error(error.message);
    secret = String(data ?? "").trim();
  } catch (error: any) {
    rpcFailure = error?.message || "erreur inconnue";
  }

  if (rpcFailure) {
    throw new Error(
      `Impossible de lire le secret PayPal côté serveur (${rpcFailure}). Vérifiez la variable SUPABASE_SERVICE_ROLE_KEY de Vercel.`
    );
  }
  if (!secret) {
    throw new Error(
      "Le secret PayPal n'est pas enregistré. Ouvrez Paramètres → PayPal et enregistrez le secret."
    );
  }
  return secret;
};

export async function getPayPalCredentials(): Promise<PayPalCredentials> {
  if (cachedCredentials && cachedCredentials.expiresAt > Date.now()) {
    return cachedCredentials.value;
  }

  const config = await loadPublicConfig();
  const mode: PayPalMode = config.paypal_mode === "sandbox" ? "sandbox" : "live";

  const credentials: PayPalCredentials = {
    mode,
    clientId: (config.paypal_client_id || DEFAULT_PAYPAL_CLIENT_ID).trim(),
    baseUrl: mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com",
  };

  // Fail fast (and early) when the secret is missing: calling an API without
  // credentials would only surface later with a less actionable error.
  await resolveClientSecret();

  cachedCredentials = { value: credentials, expiresAt: Date.now() + CREDENTIAL_CACHE_MS };
  return credentials;
}

export async function isPayPalEnabled(): Promise<boolean> {
  const config = await loadPublicConfig();
  return config.paypal_enabled == null || config.paypal_enabled === ""
    ? true
    : config.paypal_enabled === "true" || config.paypal_enabled === "1";
}

export async function getPayPalPlanPrices(): Promise<Record<string, number>> {
  const config = await loadPublicConfig();
  const raw = config.paypal_plan_prices_usd;
  if (!raw) return {};

  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed as Record<string, unknown>)
        .map(([planId, value]) => [planId, Number(value)] as const)
        .filter(([planId, value]) => Boolean(planId) && Number.isFinite(value) && value > 0)
    );
  } catch {
    return {};
  }
}

const getAccessToken = async (): Promise<string> => {
  if (cachedToken && cachedToken.expiresAt > Date.now()) {
    return cachedToken.value;
  }

  const credentials = await getPayPalCredentials();
  const secret = await resolveClientSecret();
  const basic = Buffer.from(`${credentials.clientId}:${secret}`).toString("base64");

  const response = await fetchWithTimeout(`${credentials.baseUrl}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: "grant_type=client_credentials",
  });

  if (!response.ok) {
    const detail = await readErrorPayload(response);
    throw new Error(
      response.status === 401
        ? `Identifiants PayPal refusés (401). ${detail}`
        : `Authentification PayPal impossible (${response.status}). ${detail}`
    );
  }

  const payload = (await response.json()) as { access_token?: string; expires_in?: number };
  const token = payload.access_token;
  if (!token) throw new Error("PayPal n'a retourné aucun jeton d'accès.");

  const expiresIn = Number(payload.expires_in || 3600);
  cachedToken = {
    value: token,
    expiresAt: Date.now() + Math.max(30_000, expiresIn * 1000 - TOKEN_SAFETY_MARGIN_MS),
  };
  return token;
};

export type CreatePayPalOrderInput = {
  amount: number;
  currency: string;
  /** Our internal order id (`ppal_…`), sent as custom_id/invoice_id. */
  orderId: string;
  description: string;
  returnUrl: string;
  cancelUrl: string;
};

export type CreatePayPalOrderResult = {
  id: string;
  status: string;
  approveUrl: string;
};

export async function createPayPalOrder(
  input: CreatePayPalOrderInput
): Promise<CreatePayPalOrderResult> {
  const credentials = await getPayPalCredentials();
  const token = await getAccessToken();

  const response = await fetchWithTimeout(`${credentials.baseUrl}/v2/checkout/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          description: input.description,
          custom_id: input.orderId,
          invoice_id: input.orderId,
          amount: {
            currency_code: input.currency,
            value: input.amount.toFixed(2),
          },
        },
      ],
      payment_source: {
        paypal: {
          experience_context: {
            brand_name: "Wesd Systems",
            user_action: "PAY_NOW",
            return_url: input.returnUrl,
            cancel_url: input.cancelUrl,
          },
        },
      },
    }),
  });

  if (!response.ok) {
    const detail = await readErrorPayload(response);
    throw new Error(`PayPal a refusé la commande (${response.status}). ${detail}`);
  }

  const order = (await response.json()) as {
    id?: string;
    status?: string;
    links?: Array<{ rel?: string; href?: string }>;
  };

  const approveUrl = order.links?.find((link) => link.rel === "approve")?.href;
  if (!order.id || !approveUrl) {
    throw new Error("PayPal n'a pas retourné d'URL de paiement.");
  }

  return { id: order.id, status: String(order.status || ""), approveUrl };
}

export type PayPalCaptureResult = {
  status: string;
  paypalOrderId: string;
  captureId: string | null;
  amount: string | null;
  currency: string | null;
  payerEmail: string | null;
  raw: Record<string, unknown>;
};

export async function getPayPalOrder(paypalOrderId: string): Promise<{
  status: string;
  amount: string | null;
  currency: string | null;
}> {
  const credentials = await getPayPalCredentials();
  const token = await getAccessToken();

  const response = await fetchWithTimeout(
    `${credentials.baseUrl}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`,
    {
      method: "GET",
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    }
  );

  if (!response.ok) {
    const detail = await readErrorPayload(response);
    throw new Error(`PayPal: commande introuvable (${response.status}). ${detail}`);
  }

  const order = (await response.json()) as any;
  const unit = order?.purchase_units?.[0];
  return {
    status: String(order?.status || ""),
    amount: unit?.amount?.value ? String(unit.amount.value) : null,
    currency: unit?.amount?.currency_code ? String(unit.amount.currency_code) : null,
  };
}

export async function capturePayPalOrder(paypalOrderId: string): Promise<PayPalCaptureResult> {
  const credentials = await getPayPalCredentials();
  const token = await getAccessToken();

  const response = await fetchWithTimeout(
    `${credentials.baseUrl}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: "{}",
    }
  );

  if (!response.ok) {
    const detail = await readErrorPayload(response);
    const alreadyCaptured = detail.includes("ORDER_ALREADY_CAPTURED") || response.status === 422;
    if (alreadyCaptured) {
      const existing = await getPayPalOrder(paypalOrderId);
      if (existing.status === "COMPLETED") {
        return {
          status: "COMPLETED",
          paypalOrderId,
          captureId: null,
          amount: existing.amount,
          currency: existing.currency,
          payerEmail: null,
          raw: { already_captured: true },
        };
      }
    }
    throw new Error(`PayPal: échec de la capture (${response.status}). ${detail}`);
  }

  const order = (await response.json()) as any;
  const unit = order?.purchase_units?.[0];
  const capture = unit?.payments?.captures?.[0];

  return {
    status: String(order?.status || ""),
    paypalOrderId: String(order?.id || paypalOrderId),
    captureId: capture?.id ? String(capture.id) : null,
    amount: unit?.amount?.value ? String(unit.amount.value) : null,
    currency: unit?.amount?.currency_code ? String(unit.amount.currency_code) : null,
    payerEmail: order?.payer?.email_address ? String(order.payer.email_address) : null,
    raw: order,
  };
}
