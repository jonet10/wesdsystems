import { Link } from "react-router-dom";
import {
  ArrowRight,
  BadgeDollarSign,
  Building2,
  Clock,
  Handshake,
  MousePointerClick,
  TrendingUp,
  UserPlus,
  Wallet,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCurrency } from "@/contexts/CurrencyContext";
import { usePartnersData } from "./PartnersDataContext";
import {
  PARTNER_STATUS_LABELS,
  PARTNER_STATUS_VARIANTS,
  formatDate,
  initials,
  isApprovedStatus,
} from "./types";

export default function PartnersOverview() {
  const { format } = useCurrency();
  const {
    loading,
    partners,
    tiers,
    commissions,
    payouts,
    activePartners,
    pendingApplications,
    pendingPayouts,
    monthlyCommissions,
    lifetimeCommissions,
    totalWalletBalance,
    pendingWalletBalance,
    totalReferralClicks,
    totalReferralSignups,
    totalReferralConversions,
    tierById,
    walletByPartner,
    businessesByPartner,
    commissionsByPartner,
  } = usePartnersData();

  const now = new Date();
  const newThisMonth = partners.filter((partner) => {
    const created = new Date(partner.created_at);
    return created.getMonth() === now.getMonth() && created.getFullYear() === now.getFullYear();
  }).length;

  const pendingPayoutTotal = pendingPayouts.reduce((sum, payout) => sum + payout.requested_amount, 0);

  const topPartners = [...partners]
    .map((partner) => {
      const partnerCommissions = commissionsByPartner.get(partner.id) || [];
      return {
        partner,
        clients: businessesByPartner.get(partner.id)?.length || 0,
        commissionTotal: partnerCommissions
          .filter((commission) => commission.status !== "reversed")
          .reduce((sum, commission) => sum + commission.amount, 0),
        wallet: walletByPartner.get(partner.id),
      };
    })
    .filter((row) => isApprovedStatus(row.partner.status))
    .sort((a, b) => b.commissionTotal - a.commissionTotal)
    .slice(0, 5);

  const recentActivity = [
    ...commissions.slice(0, 6).map((commission) => ({
      id: `commission-${commission.id}`,
      date: commission.created_at,
      type: "Commission",
      title:
        partners.find((partner) => partner.id === commission.partner_id)?.display_name ||
        "Partenaire",
      description: `${commission.source_event} · ${commission.rate_value}%`,
      amount: commission.amount,
      status: commission.status,
    })),
    ...payouts.slice(0, 6).map((payout) => ({
      id: `payout-${payout.id}`,
      date: payout.requested_at,
      type: "Paiement",
      title: partners.find((partner) => partner.id === payout.partner_id)?.display_name || "Partenaire",
      description: payout.payout_method,
      amount: payout.requested_amount,
      status: payout.status,
    })),
  ]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 8);

  const metrics = [
    {
      title: "Partenaires actifs",
      value: String(activePartners.length),
      detail: `${newThisMonth} nouveau(x) ce mois`,
      icon: Handshake,
    },
    {
      title: "Commissions du mois",
      value: format(monthlyCommissions),
      detail: `${format(lifetimeCommissions)} depuis le lancement`,
      icon: BadgeDollarSign,
    },
    {
      title: "À payer aux partenaires",
      value: format(pendingPayoutTotal),
      detail: `${pendingPayouts.length} demande(s) en attente`,
      icon: Wallet,
    },
    {
      title: "Solde des portefeuilles",
      value: format(totalWalletBalance),
      detail: `${format(pendingWalletBalance)} en attente de validation`,
      icon: TrendingUp,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => {
          const Icon = metric.icon;
          return (
            <Card key={metric.title}>
              <CardContent className="flex items-start justify-between p-5">
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">{metric.title}</p>
                  <p className="text-2xl font-bold">{metric.value}</p>
                  <p className="text-xs text-muted-foreground">{metric.detail}</p>
                </div>
                <span className="rounded-xl bg-primary/10 p-2 text-primary">
                  <Icon className="h-5 w-5" />
                </span>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-base">Meilleurs partenaires</CardTitle>
            <Button asChild variant="ghost" size="sm">
              <Link to="/admin/partners/directory">
                Voir le répertoire <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Partenaire</TableHead>
                    <TableHead>Palier</TableHead>
                    <TableHead className="text-right">Clients</TableHead>
                    <TableHead className="text-right">Commissions</TableHead>
                    <TableHead className="text-right">Solde</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {topPartners.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                        {loading ? "Chargement…" : "Aucun partenaire actif pour le moment."}
                      </TableCell>
                    </TableRow>
                  )}
                  {topPartners.map(({ partner, clients, commissionTotal, wallet }) => (
                    <TableRow key={partner.id}>
                      <TableCell>
                        <Link
                          to={`/admin/partners/directory/${partner.id}`}
                          className="flex items-center gap-3 hover:underline"
                        >
                          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                            {initials(partner.display_name)}
                          </span>
                          <span>
                            <span className="block font-medium">{partner.display_name}</span>
                            <span className="block text-xs text-muted-foreground">
                              {partner.company_name || partner.email || partner.referral_code}
                            </span>
                          </span>
                        </Link>
                      </TableCell>
                      <TableCell>
                        {partner.partner_tier_id
                          ? tierById.get(partner.partner_tier_id)?.name || "—"
                          : "—"}
                      </TableCell>
                      <TableCell className="text-right">{clients}</TableCell>
                      <TableCell className="text-right">{format(commissionTotal)}</TableCell>
                      <TableCell className="text-right">
                        {format(wallet?.available_balance || 0)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">À traiter</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Link
                to="/admin/partners/applications"
                className="flex items-center justify-between rounded-lg border p-3 transition-colors hover:bg-muted/40"
              >
                <div className="flex items-center gap-3">
                  <UserPlus className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <div className="text-sm font-medium">Demandes d'affiliation</div>
                    <div className="text-xs text-muted-foreground">
                      En attente de validation
                    </div>
                  </div>
                </div>
                <Badge variant={pendingApplications.length ? "destructive" : "secondary"}>
                  {pendingApplications.length}
                </Badge>
              </Link>
              <Link
                to="/admin/partners/payouts"
                className="flex items-center justify-between rounded-lg border p-3 transition-colors hover:bg-muted/40"
              >
                <div className="flex items-center gap-3">
                  <Wallet className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <div className="text-sm font-medium">Demandes de paiement</div>
                    <div className="text-xs text-muted-foreground">
                      {format(pendingPayoutTotal)} à décaisser
                    </div>
                  </div>
                </div>
                <Badge variant={pendingPayouts.length ? "destructive" : "secondary"}>
                  {pendingPayouts.length}
                </Badge>
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Performance des parrainages</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <MousePointerClick className="h-4 w-4" /> Clics
                </span>
                <span className="font-medium">{totalReferralClicks}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <UserPlus className="h-4 w-4" /> Inscriptions
                </span>
                <span className="font-medium">{totalReferralSignups}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Building2 className="h-4 w-4" /> Entreprises converties
                </span>
                <span className="font-medium">{totalReferralConversions}</span>
              </div>
              <div className="flex items-center justify-between border-t pt-3">
                <span className="flex items-center gap-2 text-muted-foreground">
                  <Clock className="h-4 w-4" /> Taux de conversion
                </span>
                <span className="font-medium">
                  {totalReferralClicks > 0
                    ? `${Math.round((totalReferralConversions / totalReferralClicks) * 100)}%`
                    : "—"}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Activité récente</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {recentActivity.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Aucune activité récente.
            </p>
          )}
          {recentActivity.map((activity) => (
            <div
              key={activity.id}
              className="flex flex-col gap-2 rounded-lg border p-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-center gap-3">
                <Badge variant="outline">{activity.type}</Badge>
                <div>
                  <div className="text-sm font-medium">{activity.title}</div>
                  <div className="text-xs text-muted-foreground">
                    {activity.description} · {formatDate(activity.date)}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3 sm:justify-end">
                <span className="text-sm font-medium">{format(activity.amount)}</span>
                <Badge
                  variant={
                    PARTNER_STATUS_VARIANTS[
                      activity.status as keyof typeof PARTNER_STATUS_VARIANTS
                    ] || "outline"
                  }
                >
                  {PARTNER_STATUS_LABELS[
                    activity.status as keyof typeof PARTNER_STATUS_LABELS
                  ] || activity.status}
                </Badge>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {partners.length > 0 && tiers.length === 0 && (
        <Card className="border-warning/30 bg-warning/5">
          <CardContent className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium">Aucun palier de commission configuré</p>
              <p className="text-sm text-muted-foreground">
                Créez au moins un palier pour attribuer des taux de commission aux partenaires.
              </p>
            </div>
            <Button asChild>
              <Link to="/admin/partners/tiers">Configurer les paliers</Link>
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
