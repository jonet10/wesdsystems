import { useMemo, useState } from "react";
import { useParams, Link } from "react-router-dom";
import {
  ArrowLeft,
  Building2,
  CreditCard,
  FileText,
  History,
  LifeBuoy,
  Mail,
  MapPin,
  Phone,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCurrency } from "@/contexts/CurrencyContext";
import { getModuleLabel } from "@/lib/modules";
import { MONCASH_PUBLIC_URLS } from "@/lib/moncash";
import { partnerPortalService } from "@/modules/partner/services/partnerPortalService";
import {
  auditActionLabel,
  businessStatusLabel,
  partnerRoleLabel,
  paymentStatusLabel,
  planNameLabel,
  subscriptionStatusLabel,
  ticketStatusLabel,
} from "@/modules/partner/labels";
import { usePartnerData } from "./PartnerDataContext";
import { toast } from "sonner";

export default function PartnerBusinessDetail() {
  const { businessId } = useParams<{ businessId: string }>();
  const { format } = useCurrency();
  const { partner, businesses, subscriptions, plans, sales, audits, tickets, isSuspended, refresh } =
    usePartnerData();

  const [ticketModal, setTicketModal] = useState(false);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<"low" | "normal" | "high" | "urgent">("normal");
  const [savingTicket, setSavingTicket] = useState(false);

  const business = useMemo(
    () => businesses.find((b) => b.id === businessId) || null,
    [businesses, businessId]
  );

  const bizSubs = useMemo(
    () => subscriptions.filter((s) => s.business_id === businessId),
    [subscriptions, businessId]
  );

  const bizSales = useMemo(
    () => sales.filter((s) => s.business_id === businessId),
    [sales, businessId]
  );

  const bizAudits = useMemo(
    () => audits.filter((a) => a.business_id === businessId),
    [audits, businessId]
  );

  const bizTickets = useMemo(
    () => tickets.filter((t) => t.business_id === businessId),
    [tickets, businessId]
  );

  if (!business) {
    return (
      <Card>
        <CardContent className="p-8 text-center space-y-3">
          <p className="text-sm text-muted-foreground">Entreprise introuvable ou accès non autorisé.</p>
          <Button asChild variant="outline" size="sm">
            <Link to="/partner/businesses">Retour à Mes entreprises</Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const isAuthorized = business.link?.access_status === "authorized";

  const handleCreateTicket = async () => {
    if (!partner?.id || !subject.trim() || !description.trim()) {
      return toast.error("Sujet et description requis.");
    }
    setSavingTicket(true);
    try {
      await partnerPortalService.createSupportTicket(partner.id, {
        business_id: business.id,
        subject: subject.trim(),
        description: description.trim(),
        priority,
      });
      toast.success("Demande d'assistance enregistrée.");
      setTicketModal(false);
      setSubject("");
      setDescription("");
      await refresh();
    } catch (err: any) {
      toast.error(err?.message || "Erreur lors de l'envoi.");
    } finally {
      setSavingTicket(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm" className="gap-1.5">
          <Link to="/partner/businesses">
            <ArrowLeft className="h-4 w-4" /> Mes entreprises
          </Link>
        </Button>

        {!isSuspended && (
          <Button size="sm" onClick={() => setTicketModal(true)} className="gap-1.5">
            <LifeBuoy className="h-4 w-4" /> Ouvrir une demande d'assistance
          </Button>
        )}
      </div>

      {/* Header card */}
      <Card className="border-border/60 shadow-sm">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center">
              <Building2 className="h-6 w-6 text-primary" />
            </div>
            <div>
              <CardTitle className="text-lg font-black">{business.name}</CardTitle>
              <CardDescription className="text-xs">
                {getModuleLabel(business.business_type)} · {business.currency_code || "HTG"} ·{" "}
                {business.country_code || "HT"}
              </CardDescription>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">{businessStatusLabel(business.status)}</Badge>
            {isAuthorized ? (
              <Badge className="bg-emerald-600 gap-1">
                <ShieldCheck className="h-3.5 w-3.5" /> Accès gestion autorisé
              </Badge>
            ) : (
              <Badge variant="outline" className="gap-1 text-amber-600 border-amber-500/40">
                <ShieldAlert className="h-3.5 w-3.5" /> Accès opérationnel restreint
              </Badge>
            )}
          </div>
        </CardHeader>

        <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs border-t pt-4">
          <div className="space-y-1">
            <span className="text-muted-foreground font-semibold">Propriétaire</span>
            <p className="font-bold text-sm">{business.owner_name || business.owner || "—"}</p>
            {business.owner_email && (
              <p className="flex items-center gap-1 text-muted-foreground">
                <Mail className="h-3 w-3" /> {business.owner_email}
              </p>
            )}
          </div>
          <div className="space-y-1">
            <span className="text-muted-foreground font-semibold">Coordonnées</span>
            <p className="flex items-center gap-1">
              <Phone className="h-3 w-3 text-muted-foreground" /> {business.phone || "—"}
            </p>
            <p className="flex items-center gap-1">
              <MapPin className="h-3 w-3 text-muted-foreground" /> {business.address || "—"}
            </p>
          </div>
          <div className="space-y-1">
            <span className="text-muted-foreground font-semibold">Relation Partenaire</span>
            <p className="font-semibold">{partnerRoleLabel(business.link?.relationship_type)}</p>
            <p className="text-muted-foreground">
              Créée le {business.created_at ? new Date(business.created_at).toLocaleDateString() : "—"}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Subscriptions & Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-border/60 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-primary" /> Abonnements
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {bizSubs.map((sub) => {
              const plan = plans.find((p) => p.id === sub.plan_id);
              const payUrl = new URL(MONCASH_PUBLIC_URLS.subscriptionPaymentUrl);
              payUrl.searchParams.set("business_id", business.id);
              payUrl.searchParams.set("subscription_id", sub.id);
              payUrl.searchParams.set("plan_id", sub.plan_id);
              payUrl.searchParams.set("amount", String(sub.price_snapshot || 0));

              return (
                <div key={sub.id} className="p-3 rounded-xl border space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm">{plan ? planNameLabel(plan.name) : sub.plan_id}</span>
                    <Badge>{subscriptionStatusLabel(sub.status)}</Badge>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Montant : {format(sub.price_snapshot || 0)}</span>
                    <span>Renouvellement : {sub.end_date || "—"}</span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full text-xs"
                    onClick={() => window.open(payUrl.toString(), "_blank")}
                  >
                    Ouvrir lien de paiement MonCash
                  </Button>
                </div>
              );
            })}
            {bizSubs.length === 0 && (
              <p className="text-xs text-muted-foreground">Aucun abonnement actif enregistré.</p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/60 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" /> Factures & Paiements autorisés
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!isAuthorized ? (
              <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs text-amber-800 dark:text-amber-300">
                L'accès détaillé aux factures nécessite l'autorisation explicite du propriétaire de l'entreprise.
              </div>
            ) : bizSales.length === 0 ? (
              <p className="text-xs text-muted-foreground">Aucune facture ou paiement enregistré.</p>
            ) : (
              <div className="space-y-2">
                {bizSales.map((s) => (
                  <div key={s.id} className="flex items-center justify-between p-2.5 rounded-lg border text-xs">
                    <div>
                      <p className="font-bold">{format(s.amount)}</p>
                      <p className="text-muted-foreground">{s.payment_reference || s.payment_method || "Paiement"}</p>
                    </div>
                    <Badge variant={s.payment_status === "paid" ? "default" : "secondary"}>
                      {paymentStatusLabel(s.payment_status)}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Audit & Support History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-border/60 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <History className="h-4 w-4 text-primary" /> Historique des événements
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {bizAudits.map((a) => (
              <div key={a.id} className="flex items-center justify-between p-2 rounded border border-border/50">
                <span className="font-semibold">{auditActionLabel(a.action)}</span>
                <span className="text-muted-foreground">{new Date(a.created_at).toLocaleString()}</span>
              </div>
            ))}
            {bizAudits.length === 0 && (
              <p className="text-muted-foreground">Aucun événement enregistré pour cette entreprise.</p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/60 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <LifeBuoy className="h-4 w-4 text-primary" /> Tickets d'assistance
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {bizTickets.map((t) => (
              <div key={t.id} className="p-2.5 rounded border space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold">{t.subject}</span>
                  <Badge variant="outline">{ticketStatusLabel(t.status)}</Badge>
                </div>
                <p className="text-muted-foreground">{t.description}</p>
              </div>
            ))}
            {bizTickets.length === 0 && (
              <p className="text-muted-foreground">Aucune demande d'assistance ouverte.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={ticketModal} onOpenChange={setTicketModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouvelle demande d'assistance — {business.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label>Sujet *</Label>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Ex: Configuration caisse POS" />
            </div>
            <div className="space-y-1">
              <Label>Priorité</Label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
              >
                <option value="low">Basse</option>
                <option value="normal">Normale</option>
                <option value="high">Haute</option>
                <option value="urgent">Urgente</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label>Description *</Label>
              <Textarea rows={4} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTicketModal(false)}>Annuler</Button>
            <Button onClick={handleCreateTicket} disabled={savingTicket}>
              {savingTicket ? "Envoi..." : "Envoyer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
