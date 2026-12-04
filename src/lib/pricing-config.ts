export const INTERNATIONAL_PRICING_KEYS = [
  "pricing_international_enabled",
  "pricing_international_base_currency",
  "pricing_international_exchange_rates",
] as const;

export interface InternationalPricingSettings {
  enabled: boolean;
  baseCurrency: string;
  /**
   * Value of one unit of the currency expressed in the base currency.
   * Example with HTG as base: { USD: 132, EUR: 143 } means 1 USD = 132 HTG.
   */
  rates: Record<string, number>;
}

export function parseInternationalPricing(
  config: Record<string, string>
): InternationalPricingSettings {
  let rates: Record<string, number> = {};

  if (config.pricing_international_exchange_rates) {
    try {
      const parsed = JSON.parse(config.pricing_international_exchange_rates);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        rates = Object.fromEntries(
          Object.entries(parsed as Record<string, unknown>)
            .map(([code, value]) => [code.toUpperCase(), Number(value)] as const)
            .filter(([, value]) => Number.isFinite(value) && value > 0)
        );
      }
    } catch {
      rates = {};
    }
  }

  return {
    enabled:
      config.pricing_international_enabled === "true" ||
      config.pricing_international_enabled === "1",
    baseCurrency: (config.pricing_international_base_currency || "HTG").toUpperCase(),
    rates,
  };
}

/**
 * Converts an amount expressed in the base currency to the target currency.
 * `rates[target]` is the value of one target currency unit in the base currency.
 */
export function convertFromBase(
  amount: number,
  baseCurrency: string,
  targetCurrency: string,
  rates: Record<string, number>
): number | null {
  if (!Number.isFinite(amount)) return null;
  if (baseCurrency === targetCurrency) return amount;

  const rate = rates[targetCurrency];
  if (!rate || rate <= 0) return null;

  return Math.round((amount / rate) * 100) / 100;
}
