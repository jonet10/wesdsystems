import { ShoppingBag } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCurrency } from "@/contexts/CurrencyContext";
import { paymentStatusLabel, payoutMethodLabel, planNameLabel } from "@/modules/partner/labels";
import { usePartnerData } from "./PartnerDataContext";

export default function PartnerSales() {
  const { format } = useCurrency();
  const { sales, businesses, plans } = usePartnerData();

  return (
    <Card className="border-border/60">
      <CardHeader>
        <CardTitle className="text-base font-bold flex items-center gap-2">
          <ShoppingBag className="h-5 w-5 text-primary" />
          Ventes & Encaissements ({sales.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Entreprise</TableHead>
              <TableHead>Plan</TableHead>
              <TableHead>Montant</TableHead>
              <TableHead>Méthode</TableHead>
              <TableHead>Référence</TableHead>
              <TableHead>Statut</TableHead>
              <TableHead>Date</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sales.map((sale) => {
              const biz = businesses.find((b) => b.id === sale.business_id);
              const plan = plans.find((p) => p.id === sale.plan_id);
              return (
                <TableRow key={sale.id}>
                  <TableCell className="font-bold">{biz?.name || sale.business_id}</TableCell>
                  <TableCell className="text-xs">{plan ? planNameLabel(plan.name) : "—"}</TableCell>
                  <TableCell className="font-bold">{format(sale.amount)}</TableCell>
                  <TableCell className="text-xs">{sale.payment_method ? payoutMethodLabel(sale.payment_method) : "—"}</TableCell>
                  <TableCell className="text-xs font-mono">{sale.payment_reference || "—"}</TableCell>
                  <TableCell>
                    <Badge variant={sale.payment_status === "paid" ? "default" : "secondary"}>
                      {paymentStatusLabel(sale.payment_status)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(sale.created_at).toLocaleDateString()}
                  </TableCell>
                </TableRow>
              );
            })}
            {sales.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground text-sm">
                  Aucune vente enregistrée pour le moment.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
