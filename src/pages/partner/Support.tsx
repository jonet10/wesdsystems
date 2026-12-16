import { useEffect, useState } from "react";
import { LifeBuoy, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { partnerPortalService } from "@/modules/partner/services/partnerPortalService";
import { ticketPriorityLabel, ticketStatusLabel } from "@/modules/partner/labels";
import { usePartnerData } from "./PartnerDataContext";
import { toast } from "sonner";

export default function PartnerSupport() {
  const { partner, businesses, tickets, isSuspended, refresh } = usePartnerData();
  const [open, setOpen] = useState(false);
  const [businessId, setBusinessId] = useState(businesses[0]?.id || "");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<"low" | "normal" | "high" | "urgent">("normal");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (businesses.length === 0) return;
    if (!businesses.some((b) => b.id === businessId)) {
      setBusinessId(businesses[0].id);
    }
  }, [businesses, businessId]);

  const handleSubmit = async () => {
    if (!partner?.id || !businessId || !subject.trim() || !description.trim()) {
      return toast.error("Veuillez remplir tous les champs obligatoires.");
    }
    setSaving(true);
    try {
      await partnerPortalService.createSupportTicket(partner.id, {
        business_id: businessId,
        subject: subject.trim(),
        description: description.trim(),
        priority,
      });
      toast.success("Demande d'assistance créée !");
      setOpen(false);
      setSubject("");
      setDescription("");
      await refresh();
    } catch (err: any) {
      toast.error(err?.message || "Erreur création ticket.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="border-border/60">
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <LifeBuoy className="h-5 w-5 text-primary" />
            Demandes d'assistance ({tickets.length})
          </CardTitle>
          {!isSuspended && businesses.length > 0 && (
            <Button size="sm" onClick={() => { setBusinessId(businesses[0]?.id || ""); setOpen(true); }} className="gap-1.5 text-xs font-bold">
              <Plus className="h-4 w-4" /> Nouveau ticket
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Entreprise</TableHead>
                <TableHead>Sujet</TableHead>
                <TableHead>Priorité</TableHead>
                <TableHead>Statut</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {tickets.map((tk) => {
                const biz = businesses.find((b) => b.id === tk.business_id);
                return (
                  <TableRow key={tk.id}>
                    <TableCell className="font-bold text-xs">{biz?.name || tk.business_id}</TableCell>
                    <TableCell className="text-xs">{tk.subject}</TableCell>
                    <TableCell><Badge variant="outline">{ticketPriorityLabel(tk.priority)}</Badge></TableCell>
                    <TableCell><Badge variant="secondary">{ticketStatusLabel(tk.status)}</Badge></TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(tk.created_at).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                );
              })}
              {tickets.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-muted-foreground text-sm">
                    Aucune demande d'assistance pour le moment.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Ouvrir une demande d'assistance</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <Label>Entreprise concernée *</Label>
              <select
                value={businessId}
                onChange={(e) => setBusinessId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
              >
                {businesses.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Sujet *</Label>
              <Input value={subject} onChange={(e) => setSubject(e.target.value)} />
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
            <Button variant="outline" onClick={() => setOpen(false)}>Annuler</Button>
            <Button onClick={handleSubmit} disabled={saving}>{saving ? "Envoi..." : "Créer"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
