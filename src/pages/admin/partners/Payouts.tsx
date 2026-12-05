import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CreditCard, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useCurrency } from "@/contexts/CurrencyContext";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/lib/supabase";
import { usePartnersData } from "./PartnersDataContext";
import {
  PAYOUT_METHOD_LABELS,
  PAYOUT_STATUS_LABELS,
  PAYOUT_STATUS_VARIANTS,
  formatDate,
  formatDateTime,
  type PartnerPayoutRow,
  type PayoutStatus,
} from "./types";

export default function PartnerPayouts() {
  const { format } = useCurrency();
  const { profile } = useAuth();
  const { partners, payouts, loading, refresh } = usePartnersData();

  const [statusFilter, setStatusFilter] = useState("pending");
  const [selectedPayout, setSelectedPayout] = useState<PartnerPayoutRow | null>(null);
  const [nextStatus, setNextStatus] = useState<PayoutStatus>("paid");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const handledPayoutRef = useRef<string | null>(null);

  const totals = useMemo(() => {
    const now = new Date();
    return {
      pending: payouts
        .filter((payout) => payout.status === "pending")
        .reduce((sum, payout) => sum + payout.requested_amount, 0),
      pendingCount: payouts.filter((payout) => payout.status === "pending").length,
      approved: payouts
        .filter((payout) => payout.status === "approved")
        .reduce((sum, payout) => sum + payout.requested_amount, 0),
      paidThisMonth: payouts
        .filter((payout) => {
          if (payout.status !== "paid" || !payout.processed_at) return false;
          const processed = new Date(payout.processed_at);
          return (
            processed.getMonth() === now.getMonth() &&
            processed.getFullYear() === now.getFullYear()
          );
        })
        .reduce((sum, payout) => sum + payout.requested_amount, 0),
      lifetimePaid: payouts
        .filter((payout) => payout.status === "paid")
        .reduce((sum, payout) => sum + payout.requested_amount, 0),
    };
  }, [payouts]);

  const counts = useMemo(() => {
    return payouts.reduce(
      (acc, payout) => {
        acc[payout.status] = (acc[payout.status] || 0) + 1;
        return acc;
      },
      { pending: 0, approved: 0, paid: 0, rejected: 0, cancelled: 0 } as Record<
        PayoutStatus,
        number
      >
    );
  }, [payouts]);

  const filteredPayouts = useMemo(() => {
    if (statusFilter === "all") return payouts;
    return payouts.filter((payout) => payout.status === statusFilter);
  }, [payouts, statusFilter]);

  const openPayout = (payout: PartnerPayoutRow) => {
    setSelectedPayout(payout);
    setNextStatus(payout.status === "pending" ? "paid" : payout.status);
    setNote(payout.note || "");
  };

  // Lien profond depuis une notification : ouvrir directement le payout.
  const targetPayoutId = searchParams.get("payout_id");
  useEffect(() => {
    if (!targetPayoutId || loading || payouts.length === 0) return;
    if (handledPayoutRef.current === targetPayoutId) return;

    const match = payouts.find((payout) => payout.id === targetPayoutId);
    if (!match) return;

    handledPayoutRef.current = targetPayoutId;
    setStatusFilter("all");
    setSelectedPayout(match);
    setNextStatus(match.status === "pending" ? "paid" : match.status);
    setNote(match.note || "");

    const next = new URLSearchParams(searchParams);
    next.delete("payout_id");
    setSearchParams(next, { replace: true });
  }, [targetPayoutId, loading, payouts, searchParams, setSearchParams]);

  const savePayout = async () => {
    if (!selectedPayout) return;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("partner_payout_requests")
        .update({
          status: nextStatus,
          note: note.trim() || null,
          processed_at: new Date().toISOString(),
          processed_by: profile?.id || null,
        })
        .eq("id", selectedPayout.id);
      if (error) throw error;
      toast.success("Paiement mis à jour.");
      setSelectedPayout(null);
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || "Impossible de traiter le paiement.");
    } finally {
      setSaving(false);
    }
  };

  const metrics = [
    {
      label: "En attente",
      value: format(totals.pending),
      detail: `${totals.pendingCount} demande(s)`,
    },
    {
      label: "Approuvé à décaisser",
      value: format(totals.approved),
      detail: "Prêt pour paiement",
    },
    {
      label: "Payé ce mois",
      value: format(totals.paidThisMonth),
      detail: "Paiements traités",
    },
    {
      label: "Total payé",
      value: format(totals.lifetimePaid),
      detail: "Depuis le lancement",
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <Card key={metric.label}>
            <CardContent className="flex items-start justify-between p-5">
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">{metric.label}</p>
                <p className="text-2xl font-bold">{metric.value}</p>
                <p className="text-xs text-muted-foreground">{metric.detail}</p>
              </div>
              <span className="rounded-xl bg-primary/10 p-2 text-primary">
                <Wallet className="h-5 w-5" />
              </span>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="space-y-4 p-4">
          <Tabs value={statusFilter} onValueChange={setStatusFilter}>
            <TabsList className="flex w-full flex-wrap justify-start">
              <TabsTrigger value="pending">À traiter ({counts.pending})</TabsTrigger>
              <TabsTrigger value="approved">Approuvés ({counts.approved})</TabsTrigger>
              <TabsTrigger value="paid">Payés ({counts.paid})</TabsTrigger>
              <TabsTrigger value="rejected">Refusés ({counts.rejected})</TabsTrigger>
              <TabsTrigger value="cancelled">Annulés ({counts.cancelled})</TabsTrigger>
              <TabsTrigger value="all">Tous ({payouts.length})</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="overflow-x-auto rounded-xl border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Partenaire</TableHead>
                  <TableHead className="text-right">Montant</TableHead>
                  <TableHead>Méthode</TableHead>
                  <TableHead>Demandé le</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Traité le</TableHead>
                  <TableHead>Note</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPayouts.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                      {loading ? "Chargement…" : "Aucun paiement dans cette catégorie."}
                    </TableCell>
                  </TableRow>
                )}
                {filteredPayouts.map((payout) => {
                  const partner = partners.find((row) => row.id === payout.partner_id);
                  return (
                    <TableRow key={payout.id}>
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
                      <TableCell className="text-right font-medium">
                        {format(payout.requested_amount)}
                      </TableCell>
                      <TableCell>{PAYOUT_METHOD_LABELS[payout.payout_method]}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(payout.requested_at)}
                      </TableCell>
                      <TableCell>
                        <Badge variant={PAYOUT_STATUS_VARIANTS[payout.status]}>
                          {PAYOUT_STATUS_LABELS[payout.status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(payout.processed_at)}
                      </TableCell>
                      <TableCell className="max-w-[220px] truncate text-sm text-muted-foreground">
                        {payout.note || "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" onClick={() => openPayout(payout)}>
                          <CreditCard className="mr-2 h-4 w-4" /> Traiter
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!selectedPayout} onOpenChange={(open) => !open && setSelectedPayout(null)}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle>Traiter le paiement</DialogTitle>
          </DialogHeader>
          {selectedPayout && (
            <div className="space-y-4">
              <div className="rounded-lg border p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Partenaire</span>
                  <span className="font-medium">
                    {partners.find((row) => row.id === selectedPayout.partner_id)?.display_name ||
                      "—"}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-muted-foreground">Montant demandé</span>
                  <span className="font-medium">
                    {format(selectedPayout.requested_amount)}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-muted-foreground">Méthode</span>
                  <span>{PAYOUT_METHOD_LABELS[selectedPayout.payout_method]}</span>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-muted-foreground">Demandé le</span>
                  <span>{formatDateTime(selectedPayout.requested_at)}</span>
                </div>
                {selectedPayout.payout_details &&
                  Object.keys(selectedPayout.payout_details).length > 0 && (
                    <div className="mt-3 border-t pt-3">
                      <p className="text-xs uppercase tracking-wide text-muted-foreground">
                        Coordonnées de paiement
                      </p>
                      <pre className="mt-1 overflow-x-auto rounded bg-muted/50 p-2 text-xs">
                        {JSON.stringify(selectedPayout.payout_details, null, 2)}
                      </pre>
                    </div>
                  )}
              </div>

              <div className="space-y-2">
                <Label>Nouveau statut</Label>
                <Select
                  value={nextStatus}
                  onValueChange={(value) => setNextStatus(value as PayoutStatus)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="approved">Approuvé</SelectItem>
                    <SelectItem value="paid">Payé</SelectItem>
                    <SelectItem value="rejected">Refusé</SelectItem>
                    <SelectItem value="cancelled">Annulé</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Note interne</Label>
                <Textarea
                  rows={3}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Référence de transaction, précision de paiement…"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedPayout(null)} disabled={saving}>
              Annuler
            </Button>
            <Button onClick={() => void savePayout()} disabled={saving}>
              {saving ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
