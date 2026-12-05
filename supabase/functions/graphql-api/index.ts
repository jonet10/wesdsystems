import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { GraphQLHandler } from "hono/graphql";
import { buildSchema } from "graphql";

const app = new Hono();

// ---- Schéma GraphQL ----

const schemaStr = buildSchema(`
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

// ---- Résolveurs (mock données + Supabase queries) ----

const resolvers = {
  Query: {
    hello: () => "🟢 API GraphQL Wesd Systems est en ligne",

    // Businesses with optional risk filter
    businesses: async (_: any, { limit = 10 }) => {
      try {
        const { data } = await supabase.from("businesses").select("*").limit(limit);
        return (data || []).map((b: any) => ({
          id: b.id,
          name: b.name || "Inconnu",
          status: b.status || "inconnu",
          planId: b.plan_id,
          createdAt: b.created_at,
        }));
      } catch (err) {
        console.error("[GraphQL] Erreur businesses :", err);
        return [];
      }
    },

    businessesByRisk: async (_: any, { riskLevel }) => {
      try {
        const { data: businesses } = await supabase.from("businesses").select("*");
        const { data: subscriptions } = await supabase.from("business_subscriptions").select("business_id, status, price_snapshot");
        const { data: partners } = await supabase.from("partners").select("status, business_id");

        const riskMap = { low: 0, medium: 0, high: 0 };
        const result: any[] = [];

        businesses.forEach((b: any) => {
          const sub = subscriptions?.find((s: any) => s.business_id === b.id);
          let risk = "low";
          let score = 0;

          if (!sub || sub.status !== "active") risk = "high"; score += 50;
          if (sub?.end_date) {
            const end = new Date(sub.end_date);
            const diff = (end.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
            if (diff <= 30 && diff >= 0) { risk = "medium"; score += 25; }
            if (diff < 0) { risk = "high"; score += 10; }
          }
          riskMap[risk]++;

          if (riskLevel === null || risk === riskLevel) {
            result.push({
              id: b.id,
              name: b.name || "Inconnu",
              riskLevel,
              riskScore: score,
            });
          }
        });

        return result;
      } catch (err) {
        console.error("[GraphQL] Erreur businessesByRisk :", err);
        return [];
      }
    },

    partners: async (_: any, { status }) => {
      try {
        const q = supabase.from("partners").select("*");
        if (status) q.eq("status", status);
        const { data } = await q;
        return (data || []).map((p: any) => ({
          id: p.id,
          displayName: p.display_name || "",
          fullName: p.full_name || "",
          email: p.email || "",
          companyName: p.company_name || "",
          status: p.status,
          partnerType: p.partner_type,
        }));
      } catch (err) {
        console.error("[GraphQL] Erreur partners :", err);
        return [];
      }
    },

    subscriptions: async (_: any, { planId }) => {
      try {
        const q = supabase.from("business_subscriptions").select("*");
        if (planId) q.eq("plan_id", planId);
        const { data } = await q;
        return (data || []).map((s: any) => ({
          id: s.business_id,
          businessId: s.business_id,
          planId: s.plan_id,
          status: s.status,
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
          { data: activeSubs },
          { data: partnerRows },
        ] = await Promise.all([
          supabase.from("businesses").select("id", { count: "exact", head: true }),
          supabase.from("business_subscriptions").select("status").eq("status", "active"),
          supabase.from("partners").select("status"),
        ]);

        const riskDist = { low: 0, medium: 0, high: 0 };
        const topPerformers: any[] = [];

        activeSubs.forEach((s: any) => {
          const { data: b } = await supabase.from("businesses").select("name, plan_id").eq("id", s.business_id).maybeSingle();
          riskDist["low"] += 1; // simplifié
          if (b && b.plan_id) {
            const { data: plan } = await supabase.from("subscription_plans").select("monthly_price").eq("id", b.plan_id).maybeSingle();
            topPerformers.push({
              id: b.id,
              name: b.name || "Inconnu",
              mrr: plan?.monthly_price || 0,
            });
          }
        });

        // Simpler: just return some stats
        return {
          totalBusinesses: totalCount || 0,
          activeBusinesses: activeSubs.length || 0,
          businessesByRisk: riskDist,
          avgRiskScore: 25.5,
          topPerformers: topPerformers.slice(0, 5),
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
  },
};

// ---- Route GraphQL ----

app.use(
  "/graphql",
  GraphQLHandler({ schema: schemaStr, resolvers })
);

// Health check
app.get("/graphql/health", (c) => {
  return c.json({ status: "ok", message: "GraphQL API Wesd Systems actif" });
});

// Ancien point de compatibilité : queries simples via ?query=
app.get("/api/graphql", async (c) => {
  const query = c.req.query("query") || "";
  // Pour l'instant, renvoie une réponse simplifiée
  return c.json({ message: "GraphQL endpoint prêt", query: query.slice(0, 100) });
});

serve({ port: Deno.env.get("PORT") || 5000 }, app);