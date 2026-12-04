import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import {
  CountryRegion,
  PlanPrice,
  detectCountryFromIP,
  detectCountryFromLocale,
  detectCountryFromTimezone,
  formatCurrency,
} from "@/lib/pricing";
import type { SubscriptionPlan, SubscriptionFeature } from "@/lib/saas";
import {
  INTERNATIONAL_PRICING_KEYS,
  convertFromBase,
  parseInternationalPricing,
  type InternationalPricingSettings,
} from "@/lib/pricing-config";

const STORAGE_REGION_KEY = "wesd_region_preference";
const PLAN_ALIASES: Record<string, string[]> = {
  starter: ["starter", "basic", "démarreur", "demarreur", "start-up"],
  pro: ["pro", "professionnel", "professional"],
  enterprise: ["enterprise", "premium", "entreprise"],
};

const FALLBACK_PRICING: Record<string, Record<string, { monthly: number; yearly: number; currency: string }>> = {
  HT: {
    starter: { monthly: 1500, yearly: 15000, currency: "HTG" },
    pro: { monthly: 2500, yearly: 25000, currency: "HTG" },
    enterprise: { monthly: 10000, yearly: 100000, currency: "HTG" },
  },
  DO: {
    starter: { monthly: 900, yearly: 9000, currency: "DOP" },
    pro: { monthly: 2500, yearly: 25000, currency: "DOP" },
    enterprise: { monthly: 4500, yearly: 45000, currency: "DOP" },
  },
  FR: {
    starter: { monthly: 9, yearly: 90, currency: "EUR" },
    pro: { monthly: 29, yearly: 290, currency: "EUR" },
    enterprise: { monthly: 49, yearly: 490, currency: "EUR" },
  },
  US: {
    starter: { monthly: 12, yearly: 120, currency: "USD" },
    pro: { monthly: 39, yearly: 390, currency: "USD" },
    enterprise: { monthly: 69, yearly: 690, currency: "USD" },
  },
  CA: {
    starter: { monthly: 16, yearly: 160, currency: "CAD" },
    pro: { monthly: 49, yearly: 490, currency: "CAD" },
    enterprise: { monthly: 79, yearly: 790, currency: "CAD" },
  },
};

interface PricingContextValue {
  detectedCountry: string;
  detectedRegionName: string;
  availableCountries: CountryRegion[];
  prices: PlanPrice[];
  isLoading: boolean;
  setCountryPreference: (countryCode: string) => void;
  priceForPlan: (planName: string) => PlanPrice | null;
  formatPrice: (amount: number, currencyCode: string) => string;
  availablePlans: SubscriptionPlan[];
  planFeatures: Map<string, SubscriptionFeature[]>;
}

const PricingContext = createContext<PricingContextValue | null>(null);

export function PricingProvider({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth();
  const [countries, setCountries] = useState<CountryRegion[]>([]);
  const [prices, setPrices] = useState<PlanPrice[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [features, setFeatures] = useState<SubscriptionFeature[]>([]);
  const [detectedCountry, setDetectedCountry] = useState("US");
  const [internationalPricing, setInternationalPricing] = useState<InternationalPricingSettings>({
    enabled: false,
    baseCurrency: "HTG",
    rates: {},
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const localPref = localStorage.getItem(STORAGE_REGION_KEY);
    if (localPref) setDetectedCountry(localPref);
  }, []);

  useEffect(() => {
    const loadPricing = async () => {
      const [countryResp, priceResp, planResp, featureResp, configResp] = await Promise.all([
        supabase.from("countries").select("country_code, country_name, currency_code, timezone, locale, enabled"),
        supabase.from("subscription_plan_prices").select("country_code, currency_code, monthly_price, yearly_price, promotion_label, promotion_percent, enabled, subscription_plans(name)"),
        supabase.from("subscription_plans").select("*").eq("active", true).order("monthly_price", { ascending: true }),
        supabase.from("subscription_features").select("*").order("sort_order", { ascending: true }),
        supabase
          .from("app_config")
          .select("key, value")
          .in("key", [...INTERNATIONAL_PRICING_KEYS]),
      ]);

      if (countryResp.data) {
        setCountries(countryResp.data as CountryRegion[]);
      }

      if (priceResp.data) {
        const normalized = priceResp.data.map((row: any) => ({
          country_code: row.country_code,
          currency_code: row.currency_code,
          monthly_price: Number(row.monthly_price || 0),
          yearly_price: Number(row.yearly_price || 0),
          promotion_label: row.promotion_label,
          promotion_percent: row.promotion_percent,
          enabled: row.enabled,
          plan_name: row.subscription_plans?.name || "Starter",
        }));
        setPrices(normalized);
      }

      if (planResp.data) {
        setPlans((planResp.data as any[]).map((p: any) => ({
          ...p,
          monthly_price: Number(p.monthly_price || 0),
          yearly_price: Number(p.yearly_price || 0),
          max_businesses: p.max_businesses === null ? null : Number(p.max_businesses),
          max_branches: p.max_branches === null ? null : Number(p.max_branches),
          max_staff: p.max_staff === null ? null : Number(p.max_staff),
        })) as SubscriptionPlan[]);
      }

      if (featureResp.data) {
        setFeatures(featureResp.data as SubscriptionFeature[]);
      }

      if (configResp.data) {
        setInternationalPricing(
          parseInternationalPricing(
            Object.fromEntries(
              (configResp.data as Array<{ key: string; value: string | null }>).map((row) => [
                row.key,
                row.value ?? "",
              ])
            )
          )
        );
      }

      const userCountry = (profile as any)?.country_code as string | undefined;
      const browserCountry = detectCountryFromLocale();
      const tzCountry = detectCountryFromTimezone();
      const ipCountry = await detectCountryFromIP();

      const resolved = userCountry || localStorage.getItem(STORAGE_REGION_KEY) || browserCountry || tzCountry || ipCountry || "US";
      setDetectedCountry(resolved.toUpperCase());
      setIsLoading(false);
    };

    void loadPricing();
  }, [profile]);

  const detectedRegionName = useMemo(() => {
    return countries.find((c) => c.country_code === detectedCountry)?.country_name || detectedCountry;
  }, [countries, detectedCountry]);

  const setCountryPreference = (countryCode: string) => {
    const normalized = countryCode.toUpperCase();
    localStorage.setItem(STORAGE_REGION_KEY, normalized);
    setDetectedCountry(normalized);
  };

  const priceForPlan = (planName: string): PlanPrice | null => {
    const normalizedPlan = planName.toLowerCase();
    const aliases = Object.entries(PLAN_ALIASES).find(([, names]) => names.includes(normalizedPlan))?.[1] || [normalizedPlan];
    const matchedPlan = plans.find((p) => aliases.includes(p.name.toLowerCase()));
    const detectedCurrency =
      countries.find((country) => country.country_code === detectedCountry)?.currency_code ||
      internationalPricing.baseCurrency;

    // 1. Admin-defined international pricing: convert each plan's base price to the
    //    local currency of the detected country using the configured exchange rates.
    if (internationalPricing.enabled && matchedPlan) {
      const monthly = convertFromBase(
        matchedPlan.monthly_price,
        internationalPricing.baseCurrency,
        detectedCurrency,
        internationalPricing.rates
      );
      const yearly = convertFromBase(
        matchedPlan.yearly_price,
        internationalPricing.baseCurrency,
        detectedCurrency,
        internationalPricing.rates
      );

      if (monthly != null && yearly != null) {
        return {
          plan_name: planName,
          monthly_price: monthly,
          yearly_price: yearly,
          currency_code: detectedCurrency,
          country_code: detectedCountry,
          enabled: true,
        };
      }
    }

    // 2. Try to find the exact localized price for the detected country in DB (subscription_plan_prices)
    const plan = prices.find(
      (p) =>
        p.enabled !== false &&
        aliases.includes((p.plan_name || "").toLowerCase()) &&
        p.country_code === detectedCountry
    );
    if (plan) return plan;

    // 3. If in Haiti, fallback to the base subscription_plans table (Admin Dashboard source of truth)
    if (matchedPlan && detectedCountry === "HT") {
      return {
        plan_name: planName,
        monthly_price: matchedPlan.monthly_price,
        yearly_price: matchedPlan.yearly_price,
        currency_code: "HTG",
        country_code: "HT",
        enabled: true,
      };
    }

    // 4. For other countries, fallback to hardcoded pricing dictionary, OR default to US ($)
    const fallbackCountry = FALLBACK_PRICING[detectedCountry] || FALLBACK_PRICING.US;
    const fallbackKey = Object.keys(PLAN_ALIASES).find((k) => PLAN_ALIASES[k].includes(normalizedPlan)) || "starter";
    const fallbackValue = fallbackCountry[fallbackKey];
    
    if (fallbackValue) {
      return {
        plan_name: planName,
        monthly_price: fallbackValue.monthly,
        yearly_price: fallbackValue.yearly,
        currency_code: fallbackValue.currency,
        country_code: detectedCountry,
        enabled: true,
      };
    }

    return null;
  };

  const formatPrice = (amount: number, currencyCode: string): string => {
    const locale = countries.find((c) => c.country_code === detectedCountry)?.locale || "en-US";
    return formatCurrency(amount, currencyCode, locale);
  };

  const planFeaturesMap = useMemo(() => {
    const map = new Map<string, SubscriptionFeature[]>();
    for (const feature of features) {
      const existing = map.get(feature.plan_id) || [];
      existing.push(feature);
      map.set(feature.plan_id, existing);
    }
    return map;
  }, [features]);

  return (
    <PricingContext.Provider
      value={{
        detectedCountry,
        detectedRegionName,
        availableCountries: countries.filter((c) => c.enabled !== false),
        prices,
        isLoading,
        setCountryPreference,
        priceForPlan,
        formatPrice,
        availablePlans: plans,
        planFeatures: planFeaturesMap,
      }}
    >
      {children}
    </PricingContext.Provider>
  );
}

export function usePricing() {
  const ctx = useContext(PricingContext);
  if (!ctx) throw new Error("usePricing must be used in PricingProvider");
  return ctx;
}
