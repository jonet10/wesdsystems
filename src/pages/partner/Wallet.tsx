import { Wallet } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useCurrency } from "@/contexts/CurrencyContext";
import { transactionTypeLabel } from "@/modules/partner/labels";
import { usePartnerData } from "./PartnerDataContext";

export default function PartnerWalletPage() {
  const { format } = useCurrency();
  const { wallet, transactions } = usePartnerData();

  const totalBalance = (wallet?.available_balance || 0) + (wallet?.pending_balance || 0);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-border/60">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground font-semibold">Solde total (Dispo + Attente)</p>
            <p className="text-2xl font-black mt-1">{format(totalBalance)}</p>
          </CardContent>
        </Card>
        <Card className="border-emerald-500/30 bg-emerald-500/5">
          <CardContent className="p-4">
            <p className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">Solde disponible</p>
            <p className="text-2xl font-black text-emerald-600 mt-1">{format(wallet?.available_balance || 0)}</p>
          </CardContent>
        </Card>
        <Card className="border-amber-500/30 bg-amber-500/5">
          <CardContent className="p-4">
            <p className="text-xs text-amber-700 dark:text-amber-400 font-semibold">Solde en attente</p>
            <p className="text-2xl font-black text-amber-600 mt-1">{format(wallet?.pending_balance || 0)}</p>
          </CardContent>
        </Card>
        <Card className="border-border/60">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground font-semibold">Total retiré</p>
            <p className="text-2xl font-black mt-1">{format(wallet?.total_payouts || 0)}</p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <Wallet className="h-5 w-5 text-primary" />
            Grand livre des transactions ({transactions.length})
          </CardTitle>
          <CardDescription className="text-xs">
            Registre immuable de vos commissions, retraits et écritures d'ajustement.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Montant</TableHead>
                <TableHead>Solde avant</TableHead>
                <TableHead>Solde après</TableHead>
                <TableHead>Note</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {transactions.map((tx) => (
                <TableRow key={tx.id}>
                  <TableCell className="text-xs">{new Date(tx.created_at).toLocaleString()}</TableCell>
                  <TableCell><Badge variant="outline">{transactionTypeLabel(tx.transaction_type)}</Badge></TableCell>
                  <TableCell className={`font-bold ${tx.amount >= 0 ? "text-emerald-600" : "text-destructive"}`}>
                    {tx.amount >= 0 ? `+${format(tx.amount)}` : format(tx.amount)}
                  </TableCell>
                  <TableCell className="text-xs">{format(tx.balance_before)}</TableCell>
                  <TableCell className="text-xs font-semibold">{format(tx.balance_after)}</TableCell>
                  <TableCell className="text-xs text-muted-foreground">{tx.note || "—"}</TableCell>
                </TableRow>
              ))}
              {transactions.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground text-sm">
                    Aucune transaction enregistrée.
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
