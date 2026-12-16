import { useMemo, useState } from "react";
import { BadgeDollarSign, Download } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCurrency } from "@/contexts/CurrencyContext";
import {
  commissionStatusLabel,
  partnerRoleLabel,
  triggerEventLabel,
} from "@/modules/partner/labels";
import { usePartnerData } from "./PartnerDataContext";

export default function PartnerCommissions() {
  const { format } = useCurrency();
  const { commissions, businesses, commissionRules } = usePartnerData();
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");

  const filtered = useMemo(() => {
    return commissions.filter((c) => {
      const matchStatus = statusFilter === "all" || c.status === statusFilter;
      const matchRole = roleFilter === "all" || (c.partner_role || "referrer") === roleFilter;
      return matchStatus && matchRole;
    });
  }, [commissions, statusFilter, roleFilter]);

  const totals = useMemo(() => {
    return commissions.reduce(
      (acc, c) => {
        if (c.status === "pending") acc.pending += c.amount;
        else if (c.status === "available" || c.status === "validated") acc.available += c.amount;
        else if (c.status === "paid") acc.paid += c.amount;
        else if (c.status === "reversed" || c.status === "cancelled") acc.reversed += c.amount;
        return acc;
      },
      { pending: 0, available: 0, paid: 0, reversed: 0 }
    );
  }, [commissions]);

  const exportCsv = () => {
    const header = "Date,Entreprise,Rôle,Événement,Base,Taux,Montant,Statut,Référence\n";
    const rows = filtered
      .map((c) => {
        const biz = businesses.find((b) => b.id === c.business_id)?.name || "";
        return [
          c.created_at,
          `"${biz.replace(/"/g, '""')}"`,
          `"${partnerRoleLabel(c.partner_role)}"`,
          `"${triggerEventLabel(c.source_event)}"`,
          c.base_amount,
          c.rate_value,
          c.amount,
          `"${commissionStatusLabel(c.status)}"`,
          `"${(c.payment_reference || "").replace(/"/g, '""')}"`,
        ].join(",");
      })
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `commissions-partenaire-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">En attente</p><p className="text-xl font-black text-amber-600">{format(totals.pending)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Disponibles</p><p className="text-xl font-black text-emerald-600">{format(totals.available)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Payées</p><p className="text-xl font-black text-primary">{format(totals.paid)}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Annulées</p><p className="text-xl font-black text-muted-foreground">{format(totals.reversed)}</p></CardContent></Card>
      </div>

      {/* Barème actif */}
      {commissionRules.length > 0 && (
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold">Barème des commissions WESD</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {commissionRules.map((r) => (
              <Badge key={r.id} variant="outline" className="text-xs py-1 px-2.5">
                {partnerRoleLabel(r.role_type)} · {triggerEventLabel(r.trigger_event)} :{" "}
                <strong className="ml-1">
                  {r.commission_mode === "fixed" ? format(r.fixed_amount) : `${r.rate_value}%`}
                </strong>
              </Badge>
            ))}
          </CardContent>
        </Card>
      )}

      <Card className="border-border/60">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <BadgeDollarSign className="h-5 w-5 text-primary" />
            Historique des commissions ({filtered.length})
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="w-36 h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous rôles</SelectItem>
                <SelectItem value="referrer">Apporteur</SelectItem>
                <SelectItem value="reseller">Revendeur</SelectItem>
                <SelectItem value="manager">Gestionnaire</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-36 h-8 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous statuts</SelectItem>
                <SelectItem value="pending">En attente</SelectItem>
                <SelectItem value="available">Disponible</SelectItem>
                <SelectItem value="paid">Payée</SelectItem>
                <SelectItem value="reversed">Annulée</SelectItem>
              </SelectContent>
            </Select>
            <Button size="sm" variant="outline" onClick={exportCsv} disabled={filtered.length === 0} className="h-8 gap-1 text-xs">
              <Download className="h-3.5 w-3.5" /> CSV
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Entreprise</TableHead>
                <TableHead>Rôle</TableHead>
                <TableHead>Événement</TableHead>
                <TableHead>Base</TableHead>
                <TableHead>Taux</TableHead>
                <TableHead>Commission</TableHead>
                <TableHead>Réf. Paiement</TableHead>
                <TableHead>Statut</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((c) => {
                const biz = businesses.find((b) => b.id === c.business_id);
                return (
                  <TableRow key={c.id}>
                    <TableCell className="font-semibold text-xs">{biz?.name || "—"}</TableCell>
                    <TableCell className="text-xs">{partnerRoleLabel(c.partner_role)}</TableCell>
                    <TableCell className="text-xs">{triggerEventLabel(c.source_event)}</TableCell>
                    <TableCell className="text-xs">{format(c.base_amount)}</TableCell>
                    <TableCell className="text-xs">{c.rate_value}%</TableCell>
                    <TableCell className="font-bold text-primary">{format(c.amount)}</TableCell>
                    <TableCell className="text-xs font-mono">{c.payment_reference || "—"}</TableCell>
                    <TableCell><Badge variant="secondary">{commissionStatusLabel(c.status)}</Badge></TableCell>
                  </TableRow>
                );
              })}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center py-8 text-muted-foreground text-sm">
                    Aucune commission enregistrée.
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
