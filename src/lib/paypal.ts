export type PayPalMode = "sandbox" | "live";

export interface PayPalSettings {
  enabled: boolean;
  mode: PayPalMode;
  clientId: string;
}

export const PAYPAL_CONFIG_KEYS = [
  "paypal_enabled",
  "paypal_mode",
  "paypal_client_id",
] as const;

// Public defaults supplied for the WesdSystems PayPal app.
// The client secret is stored server-side in `app_secrets` (see migration
// 20261204) and is never returned to the browser.
export const PAYPAL_DEFAULT_SETTINGS: PayPalSettings = {
  enabled: true,
  mode: "live",
  clientId:
    "BAA0xs6Ki9toPQxWLA3M4QXzioqI_W8VVuxkSaOz7jzecH15wNex1LgLbBFSHQUSfzcf6oez3WAuyGJfQ4",
};

export function parsePayPalSettings(config: Record<string, string>): PayPalSettings {
  const mode =
    config.paypal_mode === "sandbox"
      ? "sandbox"
      : config.paypal_mode === "live"
        ? "live"
        : PAYPAL_DEFAULT_SETTINGS.mode;
  return {
    enabled:
      config.paypal_enabled == null || config.paypal_enabled === ""
        ? PAYPAL_DEFAULT_SETTINGS.enabled
        : config.paypal_enabled === "true" || config.paypal_enabled === "1",
    mode,
    clientId: config.paypal_client_id || PAYPAL_DEFAULT_SETTINGS.clientId,
  };
}

export function payPalApiBaseUrl(mode: PayPalMode): string {
  return mode === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
}

/**
 * PayPal only supports 25 currencies and the Haitian gourde (HTG) is not one
 * of them, so every PayPal charge is billed in USD. The super admin defines
 * the USD price of each plan from Paramètres → PayPal; it is stored as JSON in
 * `app_config` (publicly readable, never a secret).
 */
export const PAYPAL_PLAN_PRICES_KEY = "paypal_plan_prices_usd";

export type PayPalPlanPrices = Record<string, number>;

export function parsePayPalPlanPrices(config: Record<string, string>): PayPalPlanPrices {
  const raw = config[PAYPAL_PLAN_PRICES_KEY];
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

export function formatUsdAmount(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(amount);
}
