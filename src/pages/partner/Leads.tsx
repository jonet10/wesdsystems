import { useState } from "react";
import { Plus, Search, Target } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BUSINESS_MODULE_OPTIONS, getModuleLabel } from "@/lib/modules";
import { partnerPortalService } from "@/modules/partner/services/partnerPortalService";
import { leadStatusLabel } from "@/modules/partner/labels";
import type { PartnerLeadRow } from "@/modules/partner/types";
import { usePartnerData } from "./PartnerDataContext";
import { toast } from "sonner";

export default function PartnerLeads() {
  const { partner, leads, isSuspended, refresh } = usePartnerData();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [businessType, setBusinessType] = useState("restaurant");
  const [estimatedPlan, setEstimatedPlan] = useState("Pro");
  const [notes, setNotes] = useState("");

  const filtered = leads.filter(
    (l) =>
      !search.trim() ||
      [l.company_name, l.contact_name, l.email, l.phone]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(search.toLowerCase()))
  );

  const handleCreateLead = async () => {
    if (!partner?.id || !companyName.trim() || !contactName.trim()) {
      return toast.error("Entreprise et contact requis.");
    }
    setSaving(true);
    try {
      await partnerPortalService.createLead(partner.id, {
        company_name: companyName.trim(),
        contact_name: contactName.trim(),
        email: email.trim() || null,
        phone: phone.trim() || null,
        business_type: businessType,
        estimated_plan: estimatedPlan,
        status: "new",
        notes: notes.trim() || null,
      });
      toast.success("Prospect ajouté !");
      setModalOpen(false);
      setCompanyName("");
      setContactName("");
      setEmail("");
      setPhone("");
      setNotes("");
      await refresh();
    } catch (err: any) {
      toast.error(err?.message || "Erreur lors de l'ajout.");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (leadId: string, status: PartnerLeadRow["status"]) => {
    try {
      await partnerPortalService.updateLeadStatus(leadId, status);
      toast.success("Statut du prospect mis à jour.");
      await refresh();
    } catch (err: any) {
      toast.error(err?.message || "Erreur mise à jour.");
    }
  };

  return (
    <div className="space-y-4">
      <Card className="border-border/60">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <Target className="h-5 w-5 text-primary" />
            Prospects ({filtered.length})
          </CardTitle>
          <div className="flex items-center gap-2">
            <div className="relative w-56">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher prospect..."
                className="pl-8 h-9 text-xs"
              />
            </div>
            {!isSuspended && (
              <Button size="sm" onClick={() => setModalOpen(true)} className="gap-1.5 text-xs font-bold">
                <Plus className="h-4 w-4" /> Nouveau prospect
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Entreprise</TableHead>
                <TableHead>Contact</TableHead>
                <TableHead>Activité</TableHead>
                <TableHead>Plan visé</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((lead) => (
                <TableRow key={lead.id}>
                  <TableCell className="font-bold">{lead.company_name}</TableCell>
                  <TableCell className="text-xs">
                    <div>{lead.contact_name}</div>
                    <div className="text-muted-foreground">{lead.email || lead.phone || "—"}</div>
                  </TableCell>
                  <TableCell className="text-xs">{getModuleLabel(lead.business_type)}</TableCell>
                  <TableCell className="text-xs">{lead.estimated_plan || "—"}</TableCell>
                  <TableCell>
                    <Badge variant="secondary" className="text-[10px]">
                      {leadStatusLabel(lead.status)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <select
                      value={lead.status}
                      onChange={(e) => void handleStatusChange(lead.id, e.target.value as any)}
                      className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                    >
                      <option value="new">Nouveau</option>
                      <option value="contacted">Contacté</option>
                      <option value="qualified">Qualifié</option>
                      <option value="converted">Converti</option>
                      <option value="lost">Perdu</option>
                    </select>
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground text-sm">
                    Aucun prospect enregistré.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ajouter un prospect</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Entreprise *</Label>
                <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Contact *</Label>
                <Input value={contactName} onChange={(e) => setContactName(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Email</Label>
                <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Téléphone</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Activité</Label>
                <select
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
                >
                  {BUSINESS_MODULE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Plan visé</Label>
                <Input value={estimatedPlan} onChange={(e) => setEstimatedPlan(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Notes</Label>
              <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Annuler</Button>
            <Button onClick={handleCreateLead} disabled={saving}>
              {saving ? "Enregistrement..." : "Ajouter"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
