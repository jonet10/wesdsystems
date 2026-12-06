import { useMemo, useState, type ComponentType, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Copy,
  CreditCard,
  Mail,
  MapPin,
  PauseCircle,
  Pencil,
  Phone,
  Save,
  Wallet,
  XCircle,
} from "lucide-react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useCurrency } from "@/contexts/CurrencyContext";
import { COUNTRIES, getCountry } from "@/lib/countries";
import { getModuleLabel } from "@/lib/modules";
import { usePartnersData } from "./PartnersDataContext";
import {
  approvePartner,
  rejectPartner,
  suspendPartner,
  updatePartnerRecord,
} from "./partnerActions";
import {
  COMMISSION_STATUS_LABELS,
  COMMISSION_STATUS_VARIANTS,
  PARTNER_LEVEL_LABELS,
  PARTNER_STATUS_LABELS,
  PARTNER_STATUS_VARIANTS,
  PAYOUT_METHOD_LABELS,
  PAYOUT_STATUS_LABELS,
  PAYOUT_STATUS_VARIANTS,
  formatDate,
  formatDateTime,
  initials,
  isApprovedStatus,
  type PartnerLevel,
  type PartnerStatus,
} from "./types";

const AUDIT_STEP_LABELS: Record<string, string> = {
  submitted: "Demande soumise",
  review_approved: "Demande approuvée",
  review_rejected: "Demande refusée",
  review_suspended: "Compte suspendu",
  review_pending: "Remise en attente",
};

interface EditForm {
  display_name: string;
  email: string;
  phone: string;
  whatsapp_number: string;
  company_name: string;
  country_code: string;
  city: string;
  region: string;
  partner_type: string;
  partner_level: PartnerLevel;
  partner_tier_id: string;
  status: PartnerStatus;
  payout_method: string;
  white_label_enabled: boolean;
  notes: string;
}

export default function PartnerDetail() {
  const { partnerId } = useParams<{ partnerId: string }>();
  const navigate = useNavigate();
  const { format } = useCurrency();
  const {
    loading,
    partners,
    tiers,
    programConfig,
    tierById,
    walletByPartner,
    businessesByPartner,
    commissionsByPartner,
    payoutsByPartner,
    auditsByPartner,
    subscriptionsByBusiness,
    refresh,
  } = usePartnersData();

  const partner = useMemo(
    () => partners.find((row) => row.id === partnerId) || null,
    [partnerId, partners]
  );

  const [approveOpen, setApproveOpen] = useState(false);
  const [approveTierId, setApproveTierId] = useState("");
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState<EditForm | null>(null);

  const wallet = partner ? walletByPartner.get(partner.id) : undefined;
  const clients = partner ? businessesByPartner.get(partner.id) || [] : [];
  const partnerCommissions = partner ? commissionsByPartner.get(partner.id) || [] : [];
  const partnerPayouts = partner ? payoutsByPartner.get(partner.id) || [] : [];
  const partnerAudits = partner ? auditsByPartner.get(partner.id) || [] : [];

  const commissionTotal = partnerCommissions
    .filter((commission) => commission.status !== "reversed")
    .reduce((sum, commission) => sum + commission.amount, 0);
  const paidPayouts = partnerPayouts
    .filter((payout) => payout.status === "paid")
    .reduce((sum, payout) => sum + payout.requested_amount, 0);

  const referralUrl =
    partner?.referral_url ||
    (partner?.referral_code ? `${programConfig.referralBaseUrl}${partner.referral_code}` : "");

  const copyReferral = async () => {
    if (!referralUrl) return;
    try {
      await navigator.clipboard.writeText(referralUrl);
      toast.success("Lien de parrainage copié.");
    } catch {
      toast.error("Impossible de copier le lien.");
    }
  };

  const openEdit = () => {
    if (!partner) return;
    setEditForm({
      display_name: partner.display_name,
      email: partner.email || "",
      phone: partner.phone || "",
      whatsapp_number: partner.whatsapp_number || "",
      company_name: partner.company_name || "",
      country_code: partner.country_code || "HT",
      city: partner.city || "",
      region: partner.region || partner.department || "",
      partner_type: partner.partner_type || "",
      partner_level: partner.partner_level,
      partner_tier_id: partner.partner_tier_id || "",
      status: partner.status === "active" ? "approved" : partner.status,
      payout_method: partner.payout_method || "moncash",
      white_label_enabled: partner.white_label_enabled,
      notes: partner.notes || "",
    });
    setEditOpen(true);
  };

  const saveEdit = async () => {
    if (!partner || !editForm) return;
    if (!editForm.display_name.trim()) {
      toast.error("Le nom du partenaire est requis.");
      return;
    }
    setSaving(true);
    try {
      await updatePartnerRecord(partner.id, {
        display_name: editForm.display_name.trim(),
        email: editForm.email.trim() || null,
        phone: editForm.phone.trim() || null,
        whatsapp_number: editForm.whatsapp_number.trim() || null,
        company_name: editForm.company_name.trim() || null,
        country_code: editForm.country_code || null,
        country_name:
          getCountry(editForm.country_code)?.name || editForm.country_code || null,
        city: editForm.city.trim() || null,
        region: editForm.region.trim() || null,
        department: editForm.region.trim() || null,
        partner_type: editForm.partner_type.trim() || null,
        partner_level: editForm.partner_level,
        partner_tier_id: editForm.partner_tier_id || null,
        status: editForm.status,
        payout_method: editForm.payout_method || null,
        white_label_enabled: editForm.white_label_enabled,
        notes: editForm.notes.trim() || null,
        approved_at:
          editForm.status === "approved" || editForm.status === "active"
            ? partner.approved_at || new Date().toISOString()
            : null,
      });
      toast.success("Partenaire mis à jour.");
      setEditOpen(false);
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || "Impossible d'enregistrer les modifications.");
    } finally {
      setSaving(false);
    }
  };

  const openApprove = () => {
    if (!partner) return;
    setApproveTierId(partner.partner_tier_id || programConfig.defaultTierId || "");
    setApproveOpen(true);
  };

  const confirmApprove = async () => {
    if (!partner) return;
    setSaving(true);
    try {
      await approvePartner(partner.id, approveTierId || null);
      toast.success("Partenaire approuvé et code de parrainage généré.");
      setApproveOpen(false);
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || "Impossible d'approuver le partenaire.");
    } finally {
      setSaving(false);
    }
  };

  const confirmReject = async () => {
    if (!partner) return;
    setSaving(true);
    try {
      await rejectPartner(partner.id, rejectReason);
      toast.success("Demande refusée.");
      setRejectOpen(false);
      setRejectReason("");
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || "Impossible de refuser la demande.");
    } finally {
      setSaving(false);
    }
  };

  const confirmSuspend = async () => {
    if (!partner) return;
    setSaving(true);
    try {
      await suspendPartner(partner.id);
      toast.success("Partenaire suspendu.");
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || "Impossible de suspendre le partenaire.");
    } finally {
      setSaving(false);
    }
  };

  if (!partner) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-lg font-medium">
            {loading ? "Chargement du partenaire…" : "Partenaire introuvable"}
          </p>
          <Button asChild variant="outline">
            <Link to="/admin/partners/directory">
              <ArrowLeft className="mr-2 h-4 w-4" /> Retour au répertoire
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const isApproved = isApprovedStatus(partner.status);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex items-start gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate("/admin/partners/directory")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-lg font-semibold text-primary">
            {initials(partner.display_name)}
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold">{partner.display_name}</h2>
              <Badge variant={PARTNER_STATUS_VARIANTS[partner.status]}>
                {PARTNER_STATUS_LABELS[partner.status]}
              </Badge>
              <Badge variant="outline">{PARTNER_LEVEL_LABELS[partner.partner_level]}</Badge>
              {partner.partner_tier_id && (
                <Badge variant="secondary">
                  {tierById.get(partner.partner_tier_id)?.name || "Palier"}
                </Badge>
              )}
            </div>
            <p className="text-sm text-muted-foreground">
              {partner.company_name || "Partenaire indépendant"} · Inscrit le{" "}
              {formatDate(partner.created_at)}
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1 text-sm">
              <span className="text-muted-foreground">Code : {partner.referral_code}</span>
              {referralUrl && (
                <Button variant="outline" size="sm" onClick={() => void copyReferral()}>
                  <Copy className="mr-2 h-4 w-4" /> Copier le lien
                </Button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 lg:justify-end">
          <Button variant="outline" onClick={openEdit}>
            <Pencil className="mr-2 h-4 w-4" /> Modifier
          </Button>
          {!isApproved && (
            <Button onClick={openApprove} disabled={saving}>
              <CheckCircle2 className="mr-2 h-4 w-4" /> Approuver
            </Button>
          )}
          {isApproved && (
            <Button variant="outline" onClick={() => void confirmSuspend()} disabled={saving}>
              <PauseCircle className="mr-2 h-4 w-4" /> Suspendre
            </Button>
          )}
          <Button variant="destructive" onClick={() => setRejectOpen(true)} disabled={saving}>
            <XCircle className="mr-2 h-4 w-4" /> Refuser
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="space-y-1 p-5">
            <p className="text-sm text-muted-foreground">Clients référés</p>
            <p className="text-2xl font-bold">{clients.length}</p>
            <p className="text-xs text-muted-foreground">
              {clients.filter((client) => isApprovedStatus(client.status)).length} actif(s)
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-1 p-5">
            <p className="text-sm text-muted-foreground">Commissions générées</p>
            <p className="text-2xl font-bold">{format(commissionTotal)}</p>
            <p className="text-xs text-muted-foreground">
              {partnerCommissions.filter((commission) => commission.status === "available").length}{" "}
              disponible(s)
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-1 p-5">
            <p className="text-sm text-muted-foreground">Solde disponible</p>
            <p className="text-2xl font-bold">{format(wallet?.available_balance || 0)}</p>
            <p className="text-xs text-muted-foreground">
              {format(wallet?.pending_balance || 0)} en attente
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-1 p-5">
            <p className="text-sm text-muted-foreground">Total payé</p>
            <p className="text-2xl font-bold">{format(paidPayouts)}</p>
            <p className="text-xs text-muted-foreground">
              {partnerPayouts.length} demande(s) de paiement
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="flex w-full flex-wrap justify-start">
          <TabsTrigger value="overview">Vue d'ensemble</TabsTrigger>
          <TabsTrigger value="clients">Clients ({clients.length})</TabsTrigger>
          <TabsTrigger value="commissions">Commissions ({partnerCommissions.length})</TabsTrigger>
          <TabsTrigger value="payouts">Paiements ({partnerPayouts.length})</TabsTrigger>
          <TabsTrigger value="history">Historique ({partnerAudits.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">Coordonnées</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <InfoRow icon={Mail} label="Email" value={partner.email || "—"} />
                <InfoRow icon={Phone} label="Téléphone" value={partner.phone || "—"} />
                <InfoRow
                  icon={Phone}
                  label="WhatsApp"
                  value={partner.whatsapp_number || "—"}
                />
                <InfoRow
                  icon={MapPin}
                  label="Localisation"
                  value={
                    [
                      partner.city,
                      partner.region || partner.department,
                      partner.country_name || getCountry(partner.country_code)?.name,
                    ]
                      .filter(Boolean)
                      .join(", ") || "—"
                  }
                />
                <InfoRow
                  icon={Building2}
                  label="Organisation"
                  value={partner.company_name || "—"}
                />
                <InfoRow label="Type de partenaire" value={partner.partner_type || "—"} />
                <InfoRow
                  icon={CreditCard}
                  label="Méthode de paiement"
                  value={
                    partner.payout_method
                      ? PAYOUT_METHOD_LABELS[partner.payout_method]
                      : "Non configurée"
                  }
                />
                <InfoRow
                  icon={Wallet}
                  label="White-label"
                  value={partner.white_label_enabled ? "Activé" : "Désactivé"}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Notes internes</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-line text-sm text-muted-foreground">
                  {partner.notes || "Aucune note pour ce partenaire."}
                </p>
                {partner.rejection_reason && (
                  <div className="mt-4 rounded-lg border border-destructive/20 bg-destructive/5 p-3 text-sm">
                    <p className="font-medium text-destructive">Motif du dernier refus</p>
                    <p className="mt-1 text-muted-foreground">{partner.rejection_reason}</p>
                  </div>
                )}
                {partner.suspended_reason && (
                  <div className="mt-4 rounded-lg border border-warning/30 bg-warning/5 p-3 text-sm">
                    <p className="font-medium">Motif de suspension</p>
                    <p className="mt-1 text-muted-foreground">{partner.suspended_reason}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="clients">
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Entreprise</TableHead>
                      <TableHead>Module</TableHead>
                      <TableHead>Statut</TableHead>
                      <TableHead>Abonnement</TableHead>
                      <TableHead>Inscrite le</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {clients.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                          Aucun client référé pour le moment.
                        </TableCell>
                      </TableRow>
                    )}
                    {clients.map((client) => {
                      const subscription = subscriptionsByBusiness.get(client.id)?.[0];
                      return (
                        <TableRow key={client.id}>
                          <TableCell className="font-medium">{client.name || "—"}</TableCell>
                          <TableCell>{getModuleLabel(client.business_type)}</TableCell>
                          <TableCell>
                            <Badge variant={client.status === "active" ? "default" : "secondary"}>
                              {client.status || "inconnu"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {subscription
                              ? `${subscription.status || "—"} · ${format(
                                  subscription.price_snapshot
                                )}`
                              : "—"}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {formatDate(client.created_at)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="commissions">
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Événement</TableHead>
                      <TableHead className="text-right">Base</TableHead>
                      <TableHead className="text-right">Taux</TableHead>
                      <TableHead className="text-right">Montant</TableHead>
                      <TableHead>Statut</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {partnerCommissions.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                          Aucune commission enregistrée.
                        </TableCell>
                      </TableRow>
                    )}
                    {partnerCommissions.map((commission) => (
                      <TableRow key={commission.id}>
                        <TableCell className="text-sm text-muted-foreground">
                          {formatDate(commission.created_at)}
                        </TableCell>
                        <TableCell>{commission.commission_type}</TableCell>
                        <TableCell>{commission.source_event}</TableCell>
                        <TableCell className="text-right">
                          {format(commission.base_amount)}
                        </TableCell>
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
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payouts">
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Demandé le</TableHead>
                      <TableHead className="text-right">Montant</TableHead>
                      <TableHead>Méthode</TableHead>
                      <TableHead>Statut</TableHead>
                      <TableHead>Traité le</TableHead>
                      <TableHead>Note</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {partnerPayouts.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                          Aucun paiement demandé.
                        </TableCell>
                      </TableRow>
                    )}
                    {partnerPayouts.map((payout) => (
                      <TableRow key={payout.id}>
                        <TableCell className="text-sm text-muted-foreground">
                          {formatDate(payout.requested_at)}
                        </TableCell>
                        <TableCell className="text-right font-medium">
                          {format(payout.requested_amount)}
                        </TableCell>
                        <TableCell>{PAYOUT_METHOD_LABELS[payout.payout_method]}</TableCell>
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
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardContent className="p-5">
              {partnerAudits.length === 0 && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Aucun événement d'audit pour ce partenaire.
                </p>
              )}
              <div className="space-y-4">
                {partnerAudits.map((audit) => (
                  <div key={audit.id} className="flex gap-3">
                    <div className="mt-1 h-2.5 w-2.5 flex-shrink-0 rounded-full bg-primary" />
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium">
                        {AUDIT_STEP_LABELS[audit.step] || audit.step}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(audit.created_at)} · {audit.outcome}
                      </p>
                      {audit.details && Object.keys(audit.details).length > 0 && (
                        <pre className="mt-1 max-w-full overflow-x-auto rounded bg-muted/50 p-2 text-[11px] text-muted-foreground">
                          {JSON.stringify(audit.details, null, 2)}
                        </pre>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={approveOpen} onOpenChange={setApproveOpen}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Approuver le partenaire</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Un code et un lien de parrainage seront générés automatiquement pour{" "}
              {partner.display_name}.
            </p>
            <div className="space-y-2">
              <Label>Palier de commission</Label>
              <Select value={approveTierId} onValueChange={setApproveTierId}>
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
              <p className="text-xs text-muted-foreground">
                Palier par défaut du programme :{" "}
                {programConfig.defaultTierId
                  ? tierById.get(programConfig.defaultTierId)?.name || "—"
                  : "non défini"}
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setApproveOpen(false)} disabled={saving}>
              Annuler
            </Button>
            <Button onClick={() => void confirmApprove()} disabled={saving}>
              {saving ? "Approbation…" : "Approuver"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent className="sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle>Refuser la demande</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Motif du refus (optionnel)</Label>
            <Textarea
              rows={4}
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              placeholder="Expliquez pourquoi la demande est refusée."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)} disabled={saving}>
              Annuler
            </Button>
            <Button variant="destructive" onClick={() => void confirmReject()} disabled={saving}>
              {saving ? "Refus…" : "Confirmer le refus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[760px]">
          <DialogHeader>
            <DialogTitle>Modifier le partenaire</DialogTitle>
          </DialogHeader>
          {editForm && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <Field label="Nom affiché">
                  <Input
                    value={editForm.display_name}
                    onChange={(event) =>
                      setEditForm({ ...editForm, display_name: event.target.value })
                    }
                  />
                </Field>
                <Field label="Email">
                  <Input
                    type="email"
                    value={editForm.email}
                    onChange={(event) => setEditForm({ ...editForm, email: event.target.value })}
                  />
                </Field>
                <Field label="Téléphone">
                  <Input
                    value={editForm.phone}
                    onChange={(event) => setEditForm({ ...editForm, phone: event.target.value })}
                  />
                </Field>
                <Field label="WhatsApp">
                  <Input
                    value={editForm.whatsapp_number}
                    onChange={(event) =>
                      setEditForm({ ...editForm, whatsapp_number: event.target.value })
                    }
                  />
                </Field>
                <Field label="Organisation">
                  <Input
                    value={editForm.company_name}
                    onChange={(event) =>
                      setEditForm({ ...editForm, company_name: event.target.value })
                    }
                  />
                </Field>
                <Field label="Type de partenaire">
                  <Input
                    value={editForm.partner_type}
                    onChange={(event) =>
                      setEditForm({ ...editForm, partner_type: event.target.value })
                    }
                  />
                </Field>
                <Field label="Ville">
                  <Input
                    value={editForm.city}
                    onChange={(event) => setEditForm({ ...editForm, city: event.target.value })}
                  />
                </Field>
                <Field label="Pays">
                  <Select
                    value={editForm.country_code || "HT"}
                    onValueChange={(value) =>
                      setEditForm({ ...editForm, country_code: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="max-h-72">
                      {COUNTRIES.map((country) => (
                        <SelectItem key={country.code} value={country.code}>
                          {country.flag} {country.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Région / département">
                  <Input
                    value={editForm.region}
                    onChange={(event) =>
                      setEditForm({ ...editForm, region: event.target.value })
                    }
                  />
                </Field>
                <Field label="Niveau">
                  <Select
                    value={editForm.partner_level}
                    onValueChange={(value) =>
                      setEditForm({ ...editForm, partner_level: value as PartnerLevel })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="affiliate">Affilié</SelectItem>
                      <SelectItem value="reseller">Revendeur</SelectItem>
                      <SelectItem value="agency">Agence</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Palier">
                  <Select
                    value={editForm.partner_tier_id || "none"}
                    onValueChange={(value) =>
                      setEditForm({
                        ...editForm,
                        partner_tier_id: value === "none" ? "" : value,
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Aucun palier</SelectItem>
                      {tiers.map((tier) => (
                        <SelectItem key={tier.id} value={tier.id}>
                          {tier.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Statut">
                  <Select
                    value={editForm.status}
                    onValueChange={(value) =>
                      setEditForm({ ...editForm, status: value as PartnerStatus })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="pending">En attente</SelectItem>
                      <SelectItem value="approved">Approuvé</SelectItem>
                      <SelectItem value="suspended">Suspendu</SelectItem>
                      <SelectItem value="rejected">Refusé</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Méthode de paiement">
                  <Select
                    value={editForm.payout_method || "moncash"}
                    onValueChange={(value) =>
                      setEditForm({ ...editForm, payout_method: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="moncash">MonCash</SelectItem>
                      <SelectItem value="natcash">NatCash</SelectItem>
                      <SelectItem value="bank_transfer">Virement bancaire</SelectItem>
                      <SelectItem value="cash">Espèces</SelectItem>
                      <SelectItem value="paypal">PayPal</SelectItem>
                      <SelectItem value="wise">Wise</SelectItem>
                      <SelectItem value="mobile_money">Mobile Money</SelectItem>
                      <SelectItem value="other">Autre</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <Field label="Notes internes">
                <Textarea
                  rows={3}
                  value={editForm.notes}
                  onChange={(event) => setEditForm({ ...editForm, notes: event.target.value })}
                />
              </Field>
              <label className="flex items-center gap-3 rounded-lg border p-3 text-sm">
                <input
                  type="checkbox"
                  checked={editForm.white_label_enabled}
                  onChange={(event) =>
                    setEditForm({ ...editForm, white_label_enabled: event.target.checked })
                  }
                />
                Activer le white-label pour ce partenaire
              </label>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)} disabled={saving}>
              Annuler
            </Button>
            <Button onClick={() => void saveEdit()} disabled={saving}>
              <Save className="mr-2 h-4 w-4" /> {saving ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon?: ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="space-y-1">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className="flex items-center gap-2 text-sm">
        {Icon && <Icon className="h-4 w-4 text-muted-foreground" />}
        <span>{value}</span>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}
