import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Download, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  COMMISSION_STATUS_LABELS,
  COMMISSION_STATUS_VARIANTS,
  downloadCsv,
  formatDate,
  type CommissionStatus,
} from "./types";

export default function PartnerCommissions() {
  const { format } = useCurrency();
  const { partners, commissions, loading } = usePartnersData();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [eventFilter, setEventFilter] = useState("all");

  const sourceEvents = useMemo(
    () => Array.from(new Set(commissions.map((commission) => commission.source_event))).sort(),
    [commissions]
  );

  const totals = useMemo(() => {
    return commissions.reduce(
      (acc, commission) => {
        const status = commission.status as CommissionStatus;
        acc[status] = (acc[status] || 0) + commission.amount;
        return acc;
      },
      { available: 0, pending: 0, paid: 0, reversed: 0 } as Record<CommissionStatus, number>
    );
  }, [commissions]);

  const filteredCommissions = useMemo(() => {
    const term = search.trim().toLowerCase();
    return commissions.filter((commission) => {
      const partner = partners.find((row) => row.id === commission.partner_id);
      const textMatch =
        !term ||
        [partner?.display_name, partner?.company_name, partner?.referral_code, commission.notes]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(term));
      const statusMatch = statusFilter === "all" || commission.status === statusFilter;
      const eventMatch = eventFilter === "all" || commission.source_event === eventFilter;
      return textMatch && statusMatch && eventMatch;
    });
  }, [commissions, eventFilter, partners, search, statusFilter]);

  const exportCsv = () => {
    downloadCsv(
      `commissions-partenaires-${new Date().toISOString().slice(0, 10)}.csv`,
      filteredCommissions.map((commission) => {
        const partner = partners.find((row) => row.id === commission.partner_id);
        return {
          date: commission.created_at,
          partenaire: partner?.display_name || "",
          code: partner?.referral_code || "",
          type: commission.commission_type,
          evenement: commission.source_event,
          base: commission.base_amount,
          taux: commission.rate_value,
          montant: commission.amount,
          devise: commission.currency_code,
          statut: commission.status,
        };
      })
    );
  };

  const metrics = [
    { label: "Disponible", value: totals.available, status: "available" },
    { label: "En attente", value: totals.pending, status: "pending" },
    { label: "Payé", value: totals.paid, status: "paid" },
    { label: "Annulé", value: totals.reversed, status: "reversed" },
  ] as const;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <Card key={metric.status}>
            <CardContent className="space-y-1 p-5">
              <p className="text-sm text-muted-foreground">{metric.label}</p>
              <p className="text-2xl font-bold">{format(metric.value)}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Rechercher un partenaire…"
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Statut" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les statuts</SelectItem>
                <SelectItem value="available">Disponible</SelectItem>
                <SelectItem value="pending">En attente</SelectItem>
                <SelectItem value="paid">Payé</SelectItem>
                <SelectItem value="reversed">Annulé</SelectItem>
              </SelectContent>
            </Select>
            <Select value={eventFilter} onValueChange={setEventFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Événement" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les événements</SelectItem>
                {sourceEvents.map((event) => (
                  <SelectItem key={event} value={event}>
                    {event}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={exportCsv} disabled={!filteredCommissions.length}>
              <Download className="mr-2 h-4 w-4" /> Exporter CSV
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Partenaire</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Événement</TableHead>
                  <TableHead className="text-right">Base</TableHead>
                  <TableHead className="text-right">Taux</TableHead>
                  <TableHead className="text-right">Montant</TableHead>
                  <TableHead>Statut</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredCommissions.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                      {loading ? "Chargement…" : "Aucune commission ne correspond aux filtres."}
                    </TableCell>
                  </TableRow>
                )}
                {filteredCommissions.map((commission) => {
                  const partner = partners.find((row) => row.id === commission.partner_id);
                  return (
                    <TableRow key={commission.id}>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(commission.created_at)}
                      </TableCell>
                      <TableCell>
                        {partner ? (
                          <Link
                            to={`/admin/partners/directory/${partner.id}`}
                            className="hover:underline"
                          >
                            <div className="font-medium">{partner.display_name}</div>
                            <div className="text-xs text-muted-foreground">
                              {partner.referral_code}
                            </div>
                          </Link>
                        ) : (
                          "—"
                        )}
                      </TableCell>
                      <TableCell>{commission.commission_type}</TableCell>
                      <TableCell>{commission.source_event}</TableCell>
                      <TableCell className="text-right">{format(commission.base_amount)}</TableCell>
                      <TableCell className="text-right">{commission.rate_value}%</TableCell>
                      <TableCell className="text-right font-medium">
                        {format(commission.amount)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={COMMISSION_STATUS_VARIANTS[commission.status]}>
                          {COMMISSION_STATUS_LABELS[commission.status]}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
