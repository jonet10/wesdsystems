import { useEffect, useState } from "react";
import { Save, Settings as SettingsIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { saveAppConfig } from "@/lib/app-config";
import { usePartnersData } from "./PartnersDataContext";
import type { PartnerProgramConfig } from "./types";

export default function PartnerSettings() {
  const { tiers, programConfig, refresh } = usePartnersData();
  const [form, setForm] = useState<PartnerProgramConfig>(programConfig);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(programConfig);
  }, [programConfig]);

  const update = <K extends keyof PartnerProgramConfig>(
    key: K,
    value: PartnerProgramConfig[K]
  ) => setForm((current) => ({ ...current, [key]: value }));

  const save = async () => {
    if (form.enabled && form.defaultTierId && !tiers.some((tier) => tier.id === form.defaultTierId)) {
      toast.error("Le palier par défaut sélectionné n'existe plus.");
      return;
    }

    setSaving(true);
    try {
      await saveAppConfig({
        partner_program_enabled: form.enabled,
        partner_auto_approve: form.autoApprove,
        partner_default_tier_id: form.defaultTierId,
        partner_default_recurring_rate: form.defaultRecurringRate,
        partner_one_time_rate: form.oneTimeRate,
        partner_cookie_window_days: form.cookieWindowDays,
        partner_min_payout: form.minPayout,
        partner_currency: form.currency.toUpperCase(),
        partner_referral_base_url: form.referralBaseUrl.trim(),
        partner_support_email: form.supportEmail.trim(),
        partner_terms: form.terms,
      });
      toast.success("Paramètres du programme partenaires sauvegardés.");
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || "Impossible de sauvegarder les paramètres.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <SettingsIcon className="h-5 w-5 text-primary" />
            Paramètres du programme
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Ces valeurs s'appliquent aux nouvelles candidatures et au calcul des commissions.
          </p>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between rounded-xl border border-border bg-muted/20 p-4">
            <div>
              <Label className="font-semibold">Programme partenaires actif</Label>
              <p className="text-sm text-muted-foreground">
                Désactivez pour fermer les candidatures et masquer le programme publiquement.
              </p>
            </div>
            <Switch
              checked={form.enabled}
              onCheckedChange={(value) => update("enabled", value)}
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border bg-muted/20 p-4">
            <div>
              <Label className="font-semibold">Approbation automatique</Label>
              <p className="text-sm text-muted-foreground">
                Les nouvelles candidatures sont approuvées sans validation manuelle.
              </p>
            </div>
            <Switch
              checked={form.autoApprove}
              onCheckedChange={(value) => update("autoApprove", value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="partner-default-tier">Palier par défaut</Label>
              <Select
                value={form.defaultTierId || "none"}
                onValueChange={(value) =>
                  update("defaultTierId", value === "none" ? "" : value)
                }
              >
                <SelectTrigger id="partner-default-tier">
                  <SelectValue placeholder="Aucun palier" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Aucun palier</SelectItem>
                  {tiers.map((tier) => (
                    <SelectItem key={tier.id} value={tier.id}>
                      {tier.name} — {tier.recurring_commission_rate}%
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="partner-currency">Devise des commissions</Label>
              <Input
                id="partner-currency"
                value={form.currency}
                maxLength={8}
                onChange={(e) => update("currency", e.target.value)}
                placeholder="HTG"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="partner-recurring">Taux récurrent par défaut (%)</Label>
              <Input
                id="partner-recurring"
                type="number"
                min="0"
                step="0.01"
                value={form.defaultRecurringRate}
                onChange={(e) =>
                  update("defaultRecurringRate", Number(e.target.value))
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="partner-onetime">Taux ponctuel par défaut (%)</Label>
              <Input
                id="partner-onetime"
                type="number"
                min="0"
                step="0.01"
                value={form.oneTimeRate}
                onChange={(e) => update("oneTimeRate", Number(e.target.value))}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="partner-cookie">Fenêtre de suivi (jours)</Label>
              <Input
                id="partner-cookie"
                type="number"
                min="1"
                step="1"
                value={form.cookieWindowDays}
                onChange={(e) =>
                  update("cookieWindowDays", Number(e.target.value))
                }
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="partner-min-payout">Retrait minimum</Label>
              <Input
                id="partner-min-payout"
                type="number"
                min="0"
                step="0.01"
                value={form.minPayout}
                onChange={(e) => update("minPayout", Number(e.target.value))}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="partner-referral-url">URL de base des liens de parrainage</Label>
            <Input
              id="partner-referral-url"
              value={form.referralBaseUrl}
              onChange={(e) => update("referralBaseUrl", e.target.value)}
              placeholder="https://wesdsystems.store/register?ref="
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="partner-support-email">Courriel de support partenaires</Label>
            <Input
              id="partner-support-email"
              type="email"
              value={form.supportEmail}
              onChange={(e) => update("supportEmail", e.target.value)}
              placeholder="support@wesdsystems.com"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="partner-terms">Conditions du programme</Label>
            <Textarea
              id="partner-terms"
              rows={6}
              value={form.terms}
              onChange={(e) => update("terms", e.target.value)}
              placeholder="Conditions affichées aux partenaires…"
            />
          </div>

          <div className="flex justify-end border-t border-border pt-4">
            <Button onClick={() => void save()} disabled={saving}>
              <Save className="mr-2 h-4 w-4" />
              {saving ? "Enregistrement…" : "Enregistrer les paramètres"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
