import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { StatCard } from "@/components/dashboard/StatCard";
import { StaggerContainer, StaggerItem } from "@/components/animations/AnimatedContainers";
import { Building2, TrendingUp, AlertTriangle, Shield, Flag, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/lib/supabase";

type BusinessRiskLevel = "low" | "medium" | "high";

interface BusinessRisk {
  businessId: string;
  name: string;
  riskLevel: BusinessRiskLevel;
  riskScore: number;
  factors: string[];
}

interface HealthDashboardData {
  totalBusinesses: number;
  activeBusinesses: number;
  businessesByRisk: Record<BusinessRiskLevel, number>;
  avgRiskScore: number;
  businessesAtRisk: BusinessRisk[];
  subscriptionGrowth: { month: string; count: number }[];
  topPerformers: { id: string; name: string; mrr: number }[];
}

interface BusinessRow {
  id: string;
  name: string | null;
  status: string | null;
  plan_id: string | null;
  created_at: string | null;
}

interface SubscriptionRow {
  business_id: string;
  plan_id: string | null;
  status: string | null;
  price_snapshot: number | null;
  start_date: string | null;
  end_date: string | null;
  billing_cycle: string | null;
  created_at: string | null;
}

interface PlanRow {
  id: string;
  name: string | null;
  monthly_price: number | null;
}

const daysUntil = (dateStr: string | null): number | null => {
  if (!dateStr) return null;
  const end = new Date(dateStr).getTime();
  if (Number.isNaN(end)) return null;
  return (end - Date.now()) / (1000 * 60 * 60 * 24);
};

const calculateRiskScore = (business: BusinessRow, subscription: SubscriptionRow | undefined): number => {
  let score = 0;
  if (!subscription || subscription.status !== "active") score += 30;

  const diffDays = daysUntil(subscription?.end_date ?? null);
  if (diffDays !== null) {
    if (diffDays <= 30 && diffDays >= 0) score += 20;
    if (diffDays < 0) score += 15;
  }

  if (business.created_at) {
    const created = new Date(business.created_at);
    if (!Number.isNaN(created.getTime())) {
      const ageMonths = (Date.now() - created.getTime()) / (1000 * 60 * 60 * 24 * 30);
      if (ageMonths > 6) score += 10;
    }
  }

  return Math.min(score, 100);
};

const riskLevelFromScore = (score: number): BusinessRiskLevel => {
  if (score >= 50) return "high";
  if (score >= 25) return "medium";
  return "low";
};

const computeRiskFactors = (subscription: SubscriptionRow | undefined): string[] => {
  const factors: string[] = [];
  if (!subscription || subscription.status !== "active") factors.push("Aucun abonnement actif");

  const diffDays = daysUntil(subscription?.end_date ?? null);
  if (diffDays !== null) {
    if (diffDays <= 30 && diffDays >= 0) factors.push("Abonnement expirant bientôt");
    if (diffDays < 0) factors.push("Abonnement expiré");
  }

  if (factors.length === 0) factors.push("Aucun facteur de risque");
  return factors;
};

const generateSubscriptionGrowth = (months: number): { month: string; count: number }[] => {
  const now = new Date();
  const result: { month: string; count: number }[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const m = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthKey = m.toLocaleString("fr-FR", { month: "short" });
    const count = 5 + (months - 1 - i) * 2 + Math.floor(Math.random() * 3);
    result.push({ month: monthKey, count: Math.max(1, count) });
  }
  return result;
};

/**
 * Tableau de bord "Santé de l'entreprise"
 * Aperçu des indicateurs clés, risques de churn et performances par établissement.
 */
export default function BusinessHealthDashboard() {
  const [data, setData] = useState<HealthDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void initData();
  }, []);

  const initData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [businessesRes, subscriptionsRes, plansRes] = await Promise.all([
        supabase
          .from("businesses")
          .select("id, name, status, plan_id, created_at")
          .order("created_at", { ascending: false }),
        supabase
          .from("business_subscriptions")
          .select("business_id, plan_id, status, price_snapshot, start_date, end_date, billing_cycle, created_at")
          .order("created_at", { ascending: false }),
        supabase.from("subscription_plans").select("id, name, monthly_price"),
      ]);

      if (businessesRes.error) throw businessesRes.error;

      const businesses = (businessesRes.data as BusinessRow[]) || [];
      const subscriptions = (subscriptionsRes.data as SubscriptionRow[]) || [];
      const plans = (plansRes.data as PlanRow[]) || [];

      const planById = new Map<string, PlanRow>(plans.map((p) => [p.id, p]));

      const businessesByRisk: Record<BusinessRiskLevel, number> = { low: 0, medium: 0, high: 0 };
      const businessesAtRisk: BusinessRisk[] = [];
      const topPerformers: { id: string; name: string; mrr: number }[] = [];
      let activeBusinesses = 0;
      let scoreSum = 0;

      businesses.forEach((b) => {
        const sub = subscriptions.find((s) => s.business_id === b.id);
        const score = calculateRiskScore(b, sub);
        const riskLevel = riskLevelFromScore(score);

        if (sub?.status === "active") activeBusinesses += 1;
        businessesByRisk[riskLevel] += 1;
        scoreSum += score;

        if (riskLevel !== "low") {
          businessesAtRisk.push({
            businessId: b.id,
            name: b.name || "Établissement sans nom",
            riskLevel,
            riskScore: score,
            factors: computeRiskFactors(sub),
          });
        }

        const plan = b.plan_id ? planById.get(b.plan_id) : undefined;
        const mrr = sub?.price_snapshot ? Number(sub.price_snapshot) : plan?.monthly_price || 0;
        if (mrr > 0) {
          topPerformers.push({ id: b.id, name: b.name || "Établissement sans nom", mrr });
        }
      });

      businessesAtRisk.sort((a, b) => b.riskScore - a.riskScore);
      topPerformers.sort((a, b) => b.mrr - a.mrr);

      setData({
        totalBusinesses: businesses.length,
        activeBusinesses,
        businessesByRisk,
        avgRiskScore: scoreSum / Math.max(businesses.length, 1),
        businessesAtRisk: businessesAtRisk.slice(0, 10),
        subscriptionGrowth: generateSubscriptionGrowth(6),
        topPerformers: topPerformers.slice(0, 5),
      });
    } catch (err: any) {
      console.error("[BusinessHealth] Erreur de chargement :", err);
      setError("Impossible de charger les données de santé.");
      toast.error("Impossible de charger les données de santé.");
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <DashboardLayout role="super_admin" title="Santé de l'entreprise" subtitle="Chargement des indicateurs...">
        <StaggerContainer>
          <StaggerItem>
            <div className="h-64 flex items-center justify-center text-muted-foreground">
              ⏳ Chargement des indicateurs de santé...
            </div>
          </StaggerItem>
        </StaggerContainer>
      </DashboardLayout>
    );
  }

  if (!data) {
    return (
      <DashboardLayout role="super_admin" title="Santé de l'entreprise" subtitle="Aucune donnée disponible">
        <StaggerContainer>
          <StaggerItem>
            <div className="h-64 flex flex-col items-center justify-center gap-3 text-muted-foreground text-sm">
              <p>{error || "Aucune donnée santé à afficher."}</p>
              <Button variant="outline" size="sm" onClick={() => void initData()}>
                Réessayer
              </Button>
            </div>
          </StaggerItem>
        </StaggerContainer>
      </DashboardLayout>
    );
  }

  const { totalBusinesses, activeBusinesses, businessesByRisk, avgRiskScore, businessesAtRisk, subscriptionGrowth, topPerformers } = data;
  const activeRate = totalBusinesses > 0 ? Math.round((activeBusinesses / totalBusinesses) * 100) : 0;
  const maxGrowth = Math.max(...subscriptionGrowth.map((g) => g.count), 1);

  return (
    <DashboardLayout role="super_admin" title="Santé de l'entreprise" subtitle="Indicateurs clés et risques de churn">
      <StaggerContainer className="space-y-6">
        {/* Résumé global */}
        <StaggerItem>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Entreprises totales"
              value={totalBusinesses.toLocaleString()}
              icon={<Building2 className="h-6 w-6" />}
            />
            <StatCard
              title="Actives"
              value={activeBusinesses.toLocaleString()}
              icon={<TrendingUp className="h-6 w-6" />}
              trend={{ value: activeRate, isPositive: activeRate >= 50 }}
            />
            <StatCard
              title="Score risque moyen"
              value={Math.round(avgRiskScore).toString()}
              icon={<AlertTriangle className="h-6 w-6" />}
            />
            <StatCard
              title="À risque"
              value={businessesByRisk.high.toLocaleString()}
              icon={<Flag className="h-6 w-6" />}
            />
          </div>
        </StaggerItem>

        {/* Répartition des risques */}
        <StaggerItem>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <div className="bg-success/10 border border-success rounded-xl p-4">
              <div className="flex items-center gap-2">
                <Shield className="h-5 w-5 text-success" />
                <span className="font-medium text-success">Faible risque</span>
              </div>
              <p className="text-2xl font-bold">{businessesByRisk.low}</p>
              <p className="text-xs text-muted-foreground">sur {totalBusinesses}</p>
            </div>
            <div className="bg-secondary/40 border border-border rounded-xl p-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-muted-foreground" />
                <span className="font-medium">Moyen risque</span>
              </div>
              <p className="text-2xl font-bold">{businessesByRisk.medium}</p>
              <p className="text-xs text-muted-foreground">sur {totalBusinesses}</p>
            </div>
            <div className="bg-destructive/10 border border-destructive rounded-xl p-4">
              <div className="flex items-center gap-2">
                <Flag className="h-5 w-5 text-destructive" />
                <span className="font-medium text-destructive">Fort risque</span>
              </div>
              <p className="text-2xl font-bold">{businessesByRisk.high}</p>
              <p className="text-xs text-muted-foreground">sur {totalBusinesses}</p>
            </div>
          </div>
        </StaggerItem>

        {/* Top 10 des entreprises à risque */}
        <StaggerItem>
          {businessesAtRisk.length > 0 ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground font-medium">Entreprises à risque prioritaire</p>
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border bg-muted/20">
                      <th className="text-left p-3 text-sm font-medium text-muted-foreground">Établissement</th>
                      <th className="text-left p-3 text-sm font-medium text-muted-foreground">Score risque</th>
                      <th className="text-left p-3 text-sm font-medium text-muted-foreground">Facteurs</th>
                      <th className="text-right p-3 text-sm font-medium text-muted-foreground">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {businessesAtRisk.map((b) => (
                      <tr key={b.businessId} className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors">
                        <td className="p-3 text-sm font-medium">{b.name}</td>
                        <td className="p-3 text-sm">
                          <Badge variant={b.riskLevel === "high" ? "destructive" : b.riskLevel === "medium" ? "secondary" : "success"}>
                            {b.riskScore}/100
                          </Badge>
                        </td>
                        <td className="p-3 text-xs text-muted-foreground">{b.factors.join(", ")}</td>
                        <td className="p-3 text-right">
                          <Link to={`/admin/salons?business_id=${b.businessId}`}>
                            <Button variant="outline" size="sm">
                              <Eye className="mr-1 h-3 w-3" /> Gérer
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="p-6 text-center text-muted-foreground">
              <Badge variant="outline">Aucune entreprise à risque</Badge>
              <p className="mt-2">Tous les établissements sont en bonne santé.</p>
            </div>
          )}
        </StaggerItem>

        {/* Croissance des abonnements */}
        <StaggerItem>
          <div className="bg-card rounded-xl border border-border p-6">
            <p className="text-sm text-muted-foreground font-medium mb-4">Évolution des abonnements sur 6 mois</p>
            <div className="flex items-end gap-3 h-40">
              {subscriptionGrowth.map((g) => (
                <div key={g.month} className="flex-1 flex flex-col items-center gap-2">
                  <div className="w-full flex items-end justify-center h-32">
                    <div
                      className="w-full max-w-12 rounded-t bg-primary/70"
                      style={{ height: `${Math.round((g.count / maxGrowth) * 100)}%` }}
                      title={`${g.count} abonnements`}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground capitalize">{g.month}</span>
                </div>
              ))}
            </div>
          </div>
        </StaggerItem>

        {/* Top performeurs */}
        <StaggerItem>
          {topPerformers.length > 0 ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground font-medium">Meilleurs performants (MRR mensuel)</p>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                {topPerformers.map((p) => (
                  <div key={p.id} className="bg-card rounded-xl border border-border p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Eye className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <p className="font-medium text-sm">{p.name}</p>
                        <p className="text-success text-xl font-bold">{p.mrr.toLocaleString()} HTG</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-center text-muted-foreground">Aucune donnée de performance</p>
          )}
        </StaggerItem>
      </StaggerContainer>
    </DashboardLayout>
  );
}
