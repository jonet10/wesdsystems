import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  DollarSign,
  PauseCircle,
  ShieldCheck,
  TrendingUp,
  Wallet,
  ArrowUpRight,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useCurrency } from "@/contexts/CurrencyContext";
import { businessStatusLabel } from "@/modules/partner/labels";
import { usePartnerData } from "./PartnerDataContext";
import { toast } from "sonner";

export default function PartnerOverview() {
  const { t } = useTranslation();
  const { format } = useCurrency();
  const { partner, wallet, businesses, subscriptions, commissions, payouts, sales } = usePartnerData();

  const stats = useMemo(() => {
    const totalBusinesses = businesses.length;
    const activeBusinesses = businesses.filter((b) => (b.status || "active") === "active").length;
    const pendingBusinesses = businesses.filter((b) => b.status === "pending" || b.status === "trialing").length;
    const suspendedBusinesses = businesses.filter((b) => b.status === "suspended").length;
    const activeSubs = subscriptions.filter((s) => s.status === "active").length;

    const generatedRevenue =
      sales.filter((s) => s.payment_status === "paid").reduce((sum, s) => sum + s.amount, 0) ||
      commissions.reduce((sum, c) => sum + c.base_amount, 0);

    const pendingCommissions = commissions
      .filter((c) => c.status === "pending")
      .reduce((sum, c) => sum + c.amount, 0);

    const availableCommissions =
      wallet?.available_balance ??
      commissions.filter((c) => c.status === "available" || c.status === "validated").reduce((sum, c) => sum + c.amount, 0);

    const totalWithdrawn =
      wallet?.total_payouts ??
      payouts.filter((p) => p.status === "paid").reduce((sum, p) => sum + p.requested_amount, 0);

    return {
      totalBusinesses,
      activeBusinesses,
      pendingBusinesses,
      suspendedBusinesses,
      activeSubs,
      generatedRevenue,
      pendingCommissions,
      availableCommissions,
      totalWithdrawn,
    };
  }, [businesses, subscriptions, sales, commissions, wallet, payouts]);

  const monthlyPerformance = useMemo(() => {
    const now = new Date();
    const months: { key: string; label: string; commissions: number; revenue: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleDateString("fr-FR", { month: "short" });
      months.push({ key, label, commissions: 0, revenue: 0 });
    }

    commissions.forEach((c) => {
      const key = c.created_at.slice(0, 7);
      const m = months.find((x) => x.key === key);
      if (m && c.status !== "reversed" && c.status !== "cancelled") {
        m.commissions += c.amount;
        m.revenue += c.base_amount;
      }
    });

    return months;
  }, [commissions]);

  const referralUrl =
    partner?.referral_url ||
    (partner?.referral_code ? `https://wesdsystems.store/register?ref=${partner.referral_code}` : "");

  const copyReferral = async () => {
    if (!referralUrl) return;
    await navigator.clipboard.writeText(referralUrl);
    toast.success("Lien de parrainage copié.");
  };

  const kpis = [
    { label: t("partner.totalBusinesses", "Total entreprises"), value: stats.totalBusinesses, icon: Building2, color: "text-primary" },
    { label: t("partner.activeBusinesses", "Entreprises actives"), value: stats.activeBusinesses, icon: CheckCircle2, color: "text-emerald-600" },
    { label: t("partner.pendingBusinesses", "En attente"), value: stats.pendingBusinesses, icon: Clock, color: "text-amber-600" },
    { label: t("partner.suspendedBusinesses", "Suspendues"), value: stats.suspendedBusinesses, icon: PauseCircle, color: "text-destructive" },
    { label: t("partner.activeSubscriptions", "Abonnements actifs"), value: stats.activeSubs, icon: ShieldCheck, color: "text-indigo-600" },
    { label: t("partner.generatedRevenue", "Revenus générés"), value: format(stats.generatedRevenue), icon: TrendingUp, color: "text-emerald-600" },
    { label: t("partner.pendingCommissions", "Commissions en attente"), value: format(stats.pendingCommissions), icon: Clock, color: "text-amber-600" },
    { label: t("partner.availableCommissions", "Commissions disponibles"), value: format(stats.availableCommissions), icon: DollarSign, color: "text-primary" },
    { label: t("partner.totalWithdrawn", "Retraits effectués"), value: format(stats.totalWithdrawn), icon: Wallet, color: "text-slate-600" },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label} className="border-border/60 shadow-sm">
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs text-muted-foreground font-semibold">{kpi.label}</p>
                  <p className="text-2xl font-black mt-1">{kpi.value}</p>
                </div>
                <div className={`h-10 w-10 rounded-xl bg-muted/60 flex items-center justify-center ${kpi.color}`}>
                  <Icon className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Chart + Referral Link */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 border-border/60 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              {t("partner.monthlyPerformance", "Évolution mensuelle des performances")}
            </CardTitle>
            <CardDescription className="text-xs">
              Revenus générés et commissions acquises sur les 6 derniers mois
            </CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyPerformance}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="label" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip />
                <Area type="monotone" dataKey="revenue" name="Revenus" stroke="#6366f1" fill="#6366f1" fillOpacity={0.12} />
                <Area type="monotone" dataKey="commissions" name="Commissions" stroke="#10b981" fill="#10b981" fillOpacity={0.2} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="border-border/60 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-bold">Lien de parrainage</CardTitle>
            <CardDescription className="text-xs">
              Partagez ce lien ou créez directement une entreprise cliente.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-2">
              <Input readOnly value={referralUrl} className="text-xs font-mono" />
              <Button variant="outline" size="icon" onClick={copyReferral}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-2 pt-2 border-t text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Dernières entreprises</span>
                <Link to="/partner/businesses" className="text-primary font-semibold hover:underline flex items-center gap-0.5">
                  Voir tout <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
              {businesses.slice(0, 3).map((b) => (
                <Link
                  key={b.id}
                  to={`/partner/businesses/${b.id}`}
                  className="flex items-center justify-between p-2 rounded-lg border border-border/50 hover:bg-muted/40 transition-colors"
                >
                  <span className="font-semibold truncate">{b.name}</span>
                  <Badge variant="secondary" className="text-[10px]">
                    {businessStatusLabel(b.status)}
                  </Badge>
                </Link>
              ))}
              {businesses.length === 0 && (
                <p className="text-muted-foreground italic">Aucune entreprise associée pour le moment.</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
