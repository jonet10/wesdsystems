import { CreditCard } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCurrency } from "@/contexts/CurrencyContext";
import { MONCASH_PUBLIC_URLS } from "@/lib/moncash";
import { planDescriptionLabel, planNameLabel, subscriptionStatusLabel } from "@/modules/partner/labels";
import { usePartnerData } from "./PartnerDataContext";

export default function PartnerSubscriptions() {
  const { format } = useCurrency();
  const { businesses, subscriptions, plans } = usePartnerData();

  const buildMonCashUrl = (sub: (typeof subscriptions)[number]) => {
    const url = new URL(MONCASH_PUBLIC_URLS.subscriptionPaymentUrl);
    const biz = businesses.find((b) => b.id === sub.business_id);
    url.searchParams.set("business_id", sub.business_id);
    url.searchParams.set("subscription_id", sub.id);
    url.searchParams.set("plan_id", sub.plan_id);
    url.searchParams.set("billing_cycle", sub.billing_cycle || "monthly");
    url.searchParams.set("business_name", biz?.name || sub.business_id);
    url.searchParams.set("amount", String(sub.price_snapshot || 0));
    url.searchParams.set("currency_code", sub.currency_code || "HTG");
    return url.toString();
  };

  return (
    <div className="space-y-6">
      {/* Plans disponibles */}
      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="text-base font-bold">Plans WESD Systems disponibles</CardTitle>
          <CardDescription className="text-xs">
            Tarifs officiels. Aucun abonnement payant n'est activé sans validation effective du paiement.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((plan) => (
            <div key={plan.id} className="p-4 rounded-xl border bg-muted/20 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-bold">{planNameLabel(plan.name)}</h3>
                <Badge variant="outline">{format(plan.monthly_price)}/mois</Badge>
              </div>
              <p className="text-xs text-muted-foreground">{planDescriptionLabel(plan.description)}</p>
              <p className="text-[11px] text-muted-foreground">
                Annuel : {format(plan.yearly_price)} · Max succursales : {plan.max_branches}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Abonnements des entreprises */}
      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-primary" />
            Abonnements de mes entreprises ({subscriptions.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Entreprise</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Cycle</TableHead>
                <TableHead>Montant</TableHead>
                <TableHead>Renouvellement</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead className="text-right">Paiement</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {subscriptions.map((sub) => {
                const biz = businesses.find((b) => b.id === sub.business_id);
                const plan = plans.find((p) => p.id === sub.plan_id);
                return (
                  <TableRow key={sub.id}>
                    <TableCell className="font-bold">{biz?.name || sub.business_id}</TableCell>
                    <TableCell className="text-xs">{plan ? planNameLabel(plan.name) : sub.plan_id}</TableCell>
                    <TableCell className="text-xs">
                      {sub.billing_cycle === "yearly" ? "Annuel" : "Mensuel"}
                    </TableCell>
                    <TableCell className="font-semibold">{format(sub.price_snapshot)}</TableCell>
                    <TableCell className="text-xs">{sub.end_date || "—"}</TableCell>
                    <TableCell>
                      <Badge variant={sub.status === "active" ? "default" : "secondary"}>
                        {subscriptionStatusLabel(sub.status)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => window.open(buildMonCashUrl(sub), "_blank")}>
                        Lien MonCash
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
              {subscriptions.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground text-sm">
                    Aucun abonnement suivi pour le moment.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
