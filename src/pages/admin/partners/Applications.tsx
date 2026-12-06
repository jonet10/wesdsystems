import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, Eye, PauseCircle, Search, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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
import { usePartnersData } from "./PartnersDataContext";
import { approvePartner, rejectPartner, suspendPartner } from "./partnerActions";
import {
  PARTNER_LEVEL_LABELS,
  PARTNER_STATUS_LABELS,
  PARTNER_STATUS_VARIANTS,
  formatDate,
  formatDateTime,
  isApprovedStatus,
  type PartnerRow,
} from "./types";
import { useTranslation } from "react-i18next";

type Decision = "approved" | "rejected" | "suspended";

export default function PartnerApplications() {
  const { loading, partners, tiers, programConfig, tierById, refresh } = usePartnersData();
  const { t } = useTranslation();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("pending");
  const [selectedPartner, setSelectedPartner] = useState<PartnerRow | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [decisionPartner, setDecisionPartner] = useState<PartnerRow | null>(null);
  const [decisionReason, setDecisionReason] = useState("");
  const [tierId, setTierId] = useState("");
  const [saving, setSaving] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const handledPartnerRef = useRef<string | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<{ text: string; loading: boolean } | null>(null);

  const totals = useMemo(() => {
    return partners.reduce(
      (acc, partner) => {
        const key =
          partner.status === "active" ? "approved" : partner.status;
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      },
      { pending: 0, approved: 0, rejected: 0, suspended: 0 } as Record<string, number>
    );
  }, [partners]);

  // Rattrapage IA : suggestion au chargement du partenaire sélectionné
  useEffect(() => {
    if (selectedPartner) {
      getAiSuggestion(selectedPartner);
    }
  }, [selectedPartner]);

  const filteredApplications = useMemo(() => {
    const term = search.trim().toLowerCase();
    return partners.filter((partner) => {
      const textMatch =
        !term ||
        [
          partner.display_name,
          partner.full_name,
          partner.email,
          partner.phone,
          partner.city,
          partner.department,
          partner.partner_type,
          partner.company_name,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(term));
      const statusMatch =
        statusFilter === "all" ||
        (statusFilter === "approved"
          ? isApprovedStatus(partner.status)
          : partner.status === statusFilter);
      return textMatch && statusMatch;
    });
  }, [partners, search, statusFilter]);

  // Lien profond depuis une notification : ouvrir directement la demande.
  const targetPartnerId = searchParams.get("partner_id");
  useEffect(() => {
    if (!targetPartnerId || loading || partners.length === 0) return;
    if (handledPartnerRef.current === targetPartnerId) return;

    const match = partners.find((partner) => partner.id === targetPartnerId);
    if (!match) return;

    handledPartnerRef.current = targetPartnerId;
    setSearch("");
    setStatusFilter("all");
    setSelectedPartner(match);

    const next = new URLSearchParams(searchParams);
    next.delete("partner_id");
    setSearchParams(next, { replace: true });
  }, [targetPartnerId, loading, partners, searchParams, setSearchParams]);

  const openDecision = (partner: PartnerRow, nextDecision: Decision) => {
    setDecisionPartner(partner);
    setDecision(nextDecision);
    setDecisionReason("");
    setTierId(partner.partner_tier_id || programConfig.defaultTierId || "");
    setSelectedPartner(null);
  };

  const confirmDecision = async () => {
    if (!decisionPartner || !decision) return;
    setSaving(true);
    try {
      if (decision === "approved") {
        await approvePartner(decisionPartner.id, tierId || null);
        toast.success("Demande approuvée et code de parrainage généré.");
      } else if (decision === "rejected") {
        await rejectPartner(decisionPartner.id, decisionReason);
        toast.success("Demande refusée.");
      } else {
        await suspendPartner(decisionPartner.id);
        toast.success("Partenaire suspendu.");
      }
      setDecision(null);
      setDecisionPartner(null);
      setDecisionReason("");
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || "Impossible de traiter la demande.");
    } finally {
      setSaving(false);
    }
  };

  // Demande de suggestion IA au fournisseur LLM
  const getAiSuggestion = async (partner: PartnerRow) => {
    setAiSuggestion({ text: "", loading: true, error: null });
    try {
      // TODO: Remplacer par votre endpoint LLM réel (OpenAI, Anthropic, local, etc.)
      // Pour l'instant on simule un délai + une suggestion générique
      await new Promise((resolve) => setTimeout(resolve, 1500));
      const suggestion = `🤖 Suggestion IA :Cette partenaire semble prometteuse – secteur ${partner.partner_type || "non défini"} – CA estimé ${
        partner.company_name ? "présent" : "à vérifier"
      }. Recommendation : **Approuver** si les conditions de tier sont remplies. Code de parrainage suggéré : PARTN-${
        partner.id.slice(0, 8).toUpperCase()
      }`;
      setAiSuggestion({ text: suggestion, loading: false });
    } catch (err: any) {
      console.error("[AI Suggestion] Erreur :", err);
      setAiSuggestion({ text: t(" Erreur lors de la génération de la suggestion IA"), loading: false, error: true });
    }
  };

  const statusCards = [
    { key: "pending", label: "En attente", value: totals.pending },
    { key: "approved", label: "Approuvées", value: totals.approved },
    { key: "rejected", label: "Refusées", value: totals.rejected },
    { key: "suspended", label: "Suspendues", value: totals.suspended },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        {statusCards.map((card) => (
          <Card key={card.key}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {card.label}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold">{card.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <CardTitle className="text-base">File de validation</CardTitle>
            <div className="relative w-full max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Rechercher une demande"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="pl-9"
              />
            </div>
          </div>
          <Tabs value={statusFilter} onValueChange={setStatusFilter}>
            <TabsList className="flex w-full flex-wrap justify-start">
              <TabsTrigger value="pending">En attente ({totals.pending})</TabsTrigger>
              <TabsTrigger value="approved">Approuvées ({totals.approved})</TabsTrigger>
              <TabsTrigger value="rejected">Refusées ({totals.rejected})</TabsTrigger>
              <TabsTrigger value="suspended">Suspendues ({totals.suspended})</TabsTrigger>
              <TabsTrigger value="all">Toutes ({partners.length})</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Partenaire</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Localisation</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Date de demande</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredApplications.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                      {loading ? "Chargement…" : "Aucune demande ne correspond aux filtres."}
                    </TableCell>
                  </TableRow>
                )}
                {filteredApplications.map((partner) => (
                  <TableRow key={partner.id}>
                    <TableCell>
                      <div className="font-medium">
                        {partner.display_name || partner.full_name || "—"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {partner.company_name || PARTNER_LEVEL_LABELS[partner.partner_level]}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">{partner.email || "—"}</div>
                      <div className="text-xs text-muted-foreground">
                        {partner.phone || partner.whatsapp_number || "—"}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {[partner.city, partner.region || partner.department, partner.country_name]
                        .filter(Boolean)
                        .join(", ") || "—"}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {partner.partner_type || "—"}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatDate(partner.created_at)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={PARTNER_STATUS_VARIANTS[partner.status]}>
                        {PARTNER_STATUS_LABELS[partner.status]}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8"
                          title="Voir la demande"
                          onClick={() => setSelectedPartner(partner)}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {!isApprovedStatus(partner.status) && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-success"
                            title="Approuver"
                            onClick={() => openDecision(partner, "approved")}
                          >
                            <CheckCircle2 className="h-4 w-4" />
                          </Button>
                        )}
                        {isApprovedStatus(partner.status) && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            title="Suspendre"
                            onClick={() => openDecision(partner, "suspended")}
                          >
                            <PauseCircle className="h-4 w-4" />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive"
                          title="Refuser"
                          onClick={() => openDecision(partner, "rejected")}
                        >
                          <XCircle className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={!!selectedPartner} onOpenChange={(open) => !open && setSelectedPartner(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[720px]">
          <DialogHeader>
            <DialogTitle>Demande partenaire</DialogTitle>
          </DialogHeader>
          {selectedPartner && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-lg font-semibold">
                    {selectedPartner.display_name || selectedPartner.full_name || "—"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {selectedPartner.company_name || selectedPartner.partner_type || "—"}
                  </p>
                </div>
                <Badge variant={PARTNER_STATUS_VARIANTS[selectedPartner.status]}>
                  {PARTNER_STATUS_LABELS[selectedPartner.status]}
                </Badge>
              </div>

              <div className="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
                <Detail label="Email" value={selectedPartner.email} />
                <Detail label="Téléphone" value={selectedPartner.phone} />
                <Detail label="WhatsApp" value={selectedPartner.whatsapp_number} />
                <Detail
                  label="Localisation"
                  value={[
                    selectedPartner.city,
                    selectedPartner.region || selectedPartner.department,
                    selectedPartner.country_name,
                  ]
                    .filter(Boolean)
                    .join(", ")}
                />
                <Detail
                  label="Pays"
                  value={
                    selectedPartner.country_name ||
                    selectedPartner.country_code ||
                    null
                  }
                />
                <Detail label="Type de partenaire" value={selectedPartner.partner_type} />
                <Detail
                  label="Niveau"
                  value={PARTNER_LEVEL_LABELS[selectedPartner.partner_level]}
                />
                <Detail
                  label="Palier"
                  value={
                    selectedPartner.partner_tier_id
                      ? tierById.get(selectedPartner.partner_tier_id)?.name
                      : null
                  }
                />
                <Detail label="Date de demande" value={formatDateTime(selectedPartner.created_at)} />
              </div>

              {/* Suggestion IA */}
              {aiSuggestion && (
                <div className="rounded-xl border p-4 text-sm mb-4">
                  <div className="flex items-start gap-3">
                    <div className="flex-shrink-0">
                      <Badge variant="secondary" className="text-xs">
                        {aiSuggestion.loading ? "⏳" : "🤖"}
                      </Badge>
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-muted-foreground">{aiSuggestion.loading ? t("Génération en cours…") : t("Suggestion IA")}</p>
                      <p className="mt-1 break-all text-sm">{aiSuggestion.text}</p>
                    </div>
                  </div>
                </div>
              )}

              {selectedPartner.referral_code && (
                <div className="rounded-xl border border-dashed p-4 text-sm">
                  <div className="font-medium">Code partenaire</div>
                  <p className="mt-1 text-muted-foreground">{selectedPartner.referral_code}</p>
                </div>
              )}

              {selectedPartner.rejection_reason && (
                <div className="rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-sm">
                  <p className="font-medium text-destructive">Motif du refus</p>
                  <p className="mt-1 text-muted-foreground">
                    {selectedPartner.rejection_reason}
                  </p>
                </div>
              )}

              {selectedPartner.notes && (
                <div className="rounded-xl border p-4 text-sm">
                  <p className="font-medium">Notes internes</p>
                  <p className="mt-1 whitespace-pre-line text-muted-foreground">
                    {selectedPartner.notes}
                  </p>
                </div>
              )}
            </div>
          )}
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button variant="outline" onClick={() => setSelectedPartner(null)}>
              Fermer
            </Button>
            {selectedPartner && (
              <>
                <Button
                  variant="destructive"
                  onClick={() => openDecision(selectedPartner, "rejected")}
                >
                  Refuser
                </Button>
                {!isApprovedStatus(selectedPartner.status) && (
                  <Button onClick={() => openDecision(selectedPartner, "approved")}>
                    Approuver
                  </Button>
                )}
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={decision !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDecision(null);
            setDecisionPartner(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle>
              {decision === "approved"
                ? "Approuver la demande"
                : decision === "rejected"
                  ? "Refuser la demande"
                  : "Suspendre le partenaire"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {decision === "approved"
                ? `Un code de parrainage sera généré pour ${
                    decisionPartner?.display_name || "ce partenaire"
                  }.`
                : decision === "rejected"
                  ? "Le partenaire sera notifié du refus. Vous pouvez préciser un motif."
                  : "Le partenaire ne pourra plus générer de commissions tant qu'il est suspendu."}
            </p>

            {decision === "approved" && (
              <div className="space-y-2">
                <Label>Palier de commission</Label>
                <Select value={tierId} onValueChange={setTierId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner un palier" />
                  </SelectTrigger>
                  <SelectContent>
                    {tiers
                      .filter((tier) => tier.active)
                      .map((tier) => (
                        <SelectItem key={tier.id} value={tier.id}>
                          {tier.name} · {tier.recurring_commission_rate}% récurrent
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {decision === "rejected" && (
              <div className="space-y-2">
                <Label>Motif du refus (optionnel)</Label>
                <Textarea
                  rows={4}
                  value={decisionReason}
                  onChange={(event) => setDecisionReason(event.target.value)}
                  placeholder="Votre demande n'a pas été approuvée."
                />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setDecision(null);
                setDecisionPartner(null);
              }}
              disabled={saving}
            >
              Annuler
            </Button>
            <Button
              variant={decision === "rejected" ? "destructive" : "default"}
              onClick={() => void confirmDecision()}
              disabled={saving}
            >
              {saving ? "Traitement…" : "Confirmer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Detail({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1">{value || "—"}</p>
    </div>
  );
}
