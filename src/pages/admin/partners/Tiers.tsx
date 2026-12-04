import { useState } from "react";
import { Crown, Plus, Power } from "lucide-react";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/lib/supabase";
import { usePartnersData } from "./PartnersDataContext";
import { slugify, type PartnerTierRow } from "./types";

interface TierFormState {
  id?: string;
  name: string;
  recurring: string;
  oneTime: string;
  fixed: string;
  description: string;
  active: boolean;
}

const EMPTY_FORM: TierFormState = {
  name: "",
  recurring: "10",
  oneTime: "0",
  fixed: "0",
  description: "",
  active: true,
};

export default function PartnerTiers() {
  const { tiers, partners, programConfig, loading, refresh } = usePartnersData();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState<TierFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const partnerCountByTier = partners.reduce<Record<string, number>>((acc, partner) => {
    if (!partner.partner_tier_id) return acc;
    acc[partner.partner_tier_id] = (acc[partner.partner_tier_id] || 0) + 1;
    return acc;
  }, {});

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (tier: PartnerTierRow) => {
    setForm({
      id: tier.id,
      name: tier.name,
      recurring: String(tier.recurring_commission_rate),
      oneTime: String(tier.one_time_commission_rate),
      fixed: String(tier.fixed_commission_amount),
      description: tier.description || "",
      active: tier.active,
    });
    setDialogOpen(true);
  };

  const saveTier = async () => {
    const name = form.name.trim();
    if (!name) {
      toast.error("Le nom du palier est obligatoire.");
      return;
    }

    const recurring = Number(form.recurring);
    const oneTime = Number(form.oneTime);
    const fixed = Number(form.fixed);

    if ([recurring, oneTime, fixed].some((value) => !Number.isFinite(value) || value < 0)) {
      toast.error("Les taux et montants doivent être des nombres positifs.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name,
        slug: slugify(name),
        recurring_commission_rate: recurring,
        one_time_commission_rate: oneTime,
        fixed_commission_amount: fixed,
        description: form.description.trim() || null,
        active: form.active,
      };

      if (form.id) {
        const { error } = await supabase
          .from("partner_tiers")
          .update(payload)
          .eq("id", form.id);
        if (error) throw error;
        toast.success("Palier mis à jour.");
      } else {
        const { error } = await supabase.from("partner_tiers").insert(payload);
        if (error) throw error;
        toast.success("Palier créé.");
      }

      setDialogOpen(false);
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || "Impossible d'enregistrer le palier.");
    } finally {
      setSaving(false);
    }
  };

  const toggleTier = async (tier: PartnerTierRow) => {
    try {
      const { error } = await supabase
        .from("partner_tiers")
        .update({ active: !tier.active })
        .eq("id", tier.id);
      if (error) throw error;
      toast.success(tier.active ? "Palier désactivé." : "Palier activé.");
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || "Impossible de modifier le palier.");
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Crown className="h-5 w-5 text-primary" />
              Paliers de partenariat
            </CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              Définissez les taux de commission appliqués à chaque niveau du programme.
            </p>
          </div>
          <Button onClick={openCreate}>
            <Plus className="mr-2 h-4 w-4" />
            Nouveau palier
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Chargement…</p>
          ) : tiers.length === 0 ? (
            <div className="rounded-xl border border-dashed py-12 text-center">
              <Crown className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-3 text-sm font-medium">Aucun palier configuré</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Créez un premier palier pour commencer à attribuer des partenaires.
              </p>
              <Button className="mt-4" onClick={openCreate}>
                <Plus className="mr-2 h-4 w-4" />
                Créer un palier
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Palier</TableHead>
                  <TableHead className="text-right">Récurrent</TableHead>
                  <TableHead className="text-right">Ponctuel</TableHead>
                  <TableHead className="text-right">Montant fixe</TableHead>
                  <TableHead className="text-right">Partenaires</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tiers.map((tier) => {
                  const isDefault =
                    Boolean(programConfig.defaultTierId) &&
                    programConfig.defaultTierId === tier.id;
                  return (
                    <TableRow key={tier.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">{tier.name}</span>
                          {isDefault && <Badge variant="outline">Par défaut</Badge>}
                        </div>
                        {tier.description && (
                          <p className="mt-1 text-xs text-muted-foreground">{tier.description}</p>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {tier.recurring_commission_rate}%
                      </TableCell>
                      <TableCell className="text-right">
                        {tier.one_time_commission_rate}%
                      </TableCell>
                      <TableCell className="text-right">
                        {tier.fixed_commission_amount.toLocaleString("fr-FR")}
                      </TableCell>
                      <TableCell className="text-right">
                        {partnerCountByTier[tier.id] || 0}
                      </TableCell>
                      <TableCell>
                        <Badge variant={tier.active ? "default" : "secondary"}>
                          {tier.active ? "Actif" : "Inactif"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="outline" size="sm" onClick={() => openEdit(tier)}>
                            Modifier
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => void toggleTier(tier)}
                          >
                            <Power className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form.id ? "Modifier le palier" : "Nouveau palier"}</DialogTitle>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="tier-name">Nom</Label>
              <Input
                id="tier-name"
                value={form.name}
                onChange={(e) => setForm((current) => ({ ...current, name: e.target.value }))}
                placeholder="Ex. Gold"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="tier-recurring">Récurrent (%)</Label>
                <Input
                  id="tier-recurring"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.recurring}
                  onChange={(e) =>
                    setForm((current) => ({ ...current, recurring: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tier-onetime">Ponctuel (%)</Label>
                <Input
                  id="tier-onetime"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.oneTime}
                  onChange={(e) =>
                    setForm((current) => ({ ...current, oneTime: e.target.value }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tier-fixed">Montant fixe</Label>
                <Input
                  id="tier-fixed"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.fixed}
                  onChange={(e) => setForm((current) => ({ ...current, fixed: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="tier-description">Description</Label>
              <Textarea
                id="tier-description"
                value={form.description}
                onChange={(e) =>
                  setForm((current) => ({ ...current, description: e.target.value }))
                }
                placeholder="Conditions et avantages de ce palier"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              Annuler
            </Button>
            <Button onClick={() => void saveTier()} disabled={saving}>
              {saving ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
