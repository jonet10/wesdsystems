/**
 * Supabase Edge Function: graphql-api
 * -----------------------------------------------------------------------------
 * API GraphQL en lecture seule sur les données Wesd Systems.
 *
 * URL :
 *   POST https://<project-ref>.supabase.co/functions/v1/graphql-api
 *        body JSON: { "query": "...", "variables": { ... } }
 *   GET  https://<project-ref>.supabase.co/functions/v1/graphql-api?query=...
 *   GET  .../graphql-api  -> health check (sans ?query)
 *
 * Exemple :
 *   { businesses(limit: 5) { id name status planId } }
 *   { healthStats { totalBusinesses activeBusinesses avgRiskScore } }
 *
 * Déploiement (API publique en lecture) :
 *   supabase functions deploy graphql-api --no-verify-jwt
 */

import { buildSchema, graphql } from "https://esm.sh/graphql@16.8.1";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false },
});

const schema = buildSchema(`
  type Query {
    hello: String
    businesses(limit: Int = 10): [Business!]!
    businessesByRisk(riskLevel: String): [BusinessRisk!]!
    partners(status: String): [Partner!]!
    subscriptions(planId: String): [Subscription!]!
    healthStats: HealthStats!
  }

  type Business {
    id: ID!
    name: String!
    status: String!
    planId: String
    createdAt: String
  }

  type BusinessRisk {
    id: ID!
    name: String!
    riskLevel: String!
    riskScore: Float!
  }

  type Partner {
    id: ID!
    displayName: String
    fullName: String
    email: String
    companyName: String
    status: String!
    partnerType: String
  }

  type Subscription {
    id: ID!
    businessId: String
    planId: String
    status: String!
    priceSnapshot: Float
    billingCycle: String
  }

  type HealthStats {
    totalBusinesses: Int!
    activeBusinesses: Int!
    businessesByRisk: RiskDistribution!
    avgRiskScore: Float!
    topPerformers: [TopPerformer!]!
  }

  type RiskDistribution {
    low: Int!
    medium: Int!
    high: Int!
  }

  type TopPerformer {
    id: String!
    name: String!
    mrr: Float!
  }
`);

type Risk = "low" | "medium" | "high";

function computeRisk(sub: any, daysToEnd: number | null): { risk: Risk; score: number } {
  if (!sub) return { risk: "high", score: 80 };
  if (sub.status !== "active") return { risk: "high", score: 70 };
  if (daysToEnd !== null) {
    if (daysToEnd < 0) return { risk: "high", score: 90 };
    if (daysToEnd <= 30) return { risk: "medium", score: 45 };
  }
  return { risk: "low", score: 10 };
}

const daysUntil = (date: string | null | undefined): number | null => {
  if (!date) return null;
  const ms = new Date(date).getTime() - Date.now();
  if (Number.isNaN(ms)) return null;
  return ms / (1000 * 60 * 60 * 24);
};

const rootValue = {
  hello: () => "🟢 API GraphQL Wesd Systems est en ligne",

  businesses: async (args: { limit?: number }) => {
    try {
      const { data } = await supabase
        .from("businesses")
        .select("*")
        .limit(args?.limit ?? 10);
      return (data || []).map((b: any) => ({
        id: b.id,
        name: b.name || "Inconnu",
        status: b.status || "inconnu",
        planId: b.plan_id ?? null,
        createdAt: b.created_at ?? null,
      }));
    } catch (err) {
      console.error("[GraphQL] Erreur businesses :", err);
      return [];
    }
  },

  businessesByRisk: async (args: { riskLevel?: string | null }) => {
    try {
      const [{ data: businesses }, { data: subs }] = await Promise.all([
        supabase.from("businesses").select("id, name"),
        supabase.from("business_subscriptions").select("business_id, status, end_date"),
      ]);

      const subByBusiness = new Map<string, any>();
      for (const s of subs || []) subByBusiness.set(s.business_id, s);

      const wanted = args?.riskLevel ?? null;
      const result: any[] = [];

      for (const b of businesses || []) {
        const sub = subByBusiness.get(b.id);
        const { risk, score } = computeRisk(sub, daysUntil(sub?.end_date));
        if (wanted === null || risk === wanted) {
          result.push({
            id: b.id,
            name: b.name || "Inconnu",
            riskLevel: risk,
            riskScore: score,
          });
        }
      }
      return result;
    } catch (err) {
      console.error("[GraphQL] Erreur businessesByRisk :", err);
      return [];
    }
  },

  partners: async (args: { status?: string | null }) => {
    try {
      const q = supabase.from("partners").select("*");
      if (args?.status) q.eq("status", args.status);
      const { data } = await q;
      return (data || []).map((p: any) => ({
        id: p.id,
        displayName: p.display_name || "",
        fullName: p.full_name || "",
        email: p.email || "",
        companyName: p.company_name || "",
        status: p.status || "unknown",
        partnerType: p.partner_type ?? null,
      }));
    } catch (err) {
      console.error("[GraphQL] Erreur partners :", err);
      return [];
    }
  },

  subscriptions: async (args: { planId?: string | null }) => {
    try {
      const q = supabase.from("business_subscriptions").select("*");
      if (args?.planId) q.eq("plan_id", args.planId);
      const { data } = await q;
      return (data || []).map((s: any) => ({
        id: s.business_id,
        businessId: s.business_id,
        planId: s.plan_id ?? null,
        status: s.status || "unknown",
        priceSnapshot: s.price_snapshot || 0,
        billingCycle: s.billing_cycle || "monthly",
      }));
    } catch (err) {
      console.error("[GraphQL] Erreur subscriptions :", err);
      return [];
    }
  },

  healthStats: async () => {
    try {
      const [
        { count: totalCount },
        { data: subs },
        { data: businesses },
        { data: plans },
      ] = await Promise.all([
        supabase.from("businesses").select("id", { count: "exact", head: true }),
        supabase.from("business_subscriptions").select("business_id, status, end_date"),
        supabase.from("businesses").select("id, name, plan_id"),
        supabase.from("subscription_plans").select("id, monthly_price"),
      ]);

      const planMap = new Map<string, number>(
        (plans || []).map((p: any) => [p.id, Number(p.monthly_price) || 0]),
      );
      const businessMap = new Map<string, any>(
        (businesses || []).map((b: any) => [b.id, b]),
      );

      const riskDist: Record<Risk, number> = { low: 0, medium: 0, high: 0 };
      let scoreSum = 0;
      let totalSubs = 0;

      for (const s of subs || []) {
        totalSubs += 1;
        const { risk, score } = computeRisk(s, daysUntil(s.end_date));
        riskDist[risk] += 1;
        scoreSum += score;
      }

      const activeSubs = (subs || []).filter((s: any) => s.status === "active");
      const topPerformers = activeSubs
        .map((s: any) => {
          const b = businessMap.get(s.business_id);
          const mrr = b?.plan_id ? (planMap.get(b.plan_id) || 0) : 0;
          return { id: s.business_id, name: b?.name || "Inconnu", mrr };
        })
        .sort((a: any, b: any) => b.mrr - a.mrr)
        .slice(0, 5);

      return {
        totalBusinesses: totalCount || 0,
        activeBusinesses: activeSubs.length,
        businessesByRisk: riskDist,
        avgRiskScore: totalSubs > 0 ? Number((scoreSum / totalSubs).toFixed(1)) : 0,
        topPerformers,
      };
    } catch (err) {
      console.error("[GraphQL] Erreur healthStats :", err);
      return {
        totalBusinesses: 0,
        activeBusinesses: 0,
        businessesByRisk: { low: 0, medium: 0, high: 0 },
        avgRiskScore: 0,
        topPerformers: [],
      };
    }
  },
};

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
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    Vary: "Origin",
  };
};

const json = (data: unknown, status: number, cors: Record<string, string>) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  const corsHeaders = getCorsHeaders(req.headers.get("Origin"));

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    let query = "";
    let variables: Record<string, unknown> = {};
    let operationName: string | undefined;

    if (req.method === "GET") {
      const url = new URL(req.url);
      query = url.searchParams.get("query") || "";
      const rawVars = url.searchParams.get("variables");
      if (rawVars) {
        try {
          variables = JSON.parse(rawVars);
        } catch {
          return json({ errors: [{ message: "variables JSON invalides" }] }, 400, corsHeaders);
        }
      }
      operationName = url.searchParams.get("operationName") || undefined;

      if (!query) {
        return json(
          {
            status: "ok",
            message: "GraphQL API Wesd Systems actif",
            endpoint: "POST /functions/v1/graphql-api  { query, variables }",
          },
          200,
          corsHeaders,
        );
      }
    } else if (req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      query = (body as any)?.query || "";
      variables = (body as any)?.variables || {};
      operationName = (body as any)?.operationName || undefined;
    } else {
      return json({ errors: [{ message: "Method not allowed" }] }, 405, corsHeaders);
    }

    if (!query) {
      return json({ errors: [{ message: "Le champ 'query' est requis." }] }, 400, corsHeaders);
    }

    const result = await graphql({
      schema,
      source: query,
      rootValue,
      variableValues: variables,
      operationName,
    });

    return json(result, 200, corsHeaders);
  } catch (err) {
    console.error("[GraphQL] Erreur générale :", err);
    return json({ errors: [{ message: (err as Error).message }] }, 500, corsHeaders);
  }
});
