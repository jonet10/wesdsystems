import { useEffect, useState } from "react";
import { Save, Settings as SettingsIcon } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { partnerPortalService } from "@/modules/partner/services/partnerPortalService";
import { partnerRoleLabel } from "@/modules/partner/labels";
import { usePartnerData } from "./PartnerDataContext";
import { toast } from "sonner";

export default function PartnerSettingsPage() {
  const { partner, roles, refresh } = usePartnerData();
  const [displayName, setDisplayName] = useState(partner?.display_name || "");
  const [companyName, setCompanyName] = useState(partner?.company_name || "");
  const [phone, setPhone] = useState(partner?.phone || "");
  const [whatsapp, setWhatsapp] = useState(partner?.whatsapp_number || "");
  const [payoutMethod, setPayoutMethod] = useState<string>(partner?.payout_method || "moncash");
  const [moncash, setMoncash] = useState(partner?.moncash_number || "");
  const [natcash, setNatcash] = useState(partner?.natcash_number || "");
  const [saving, setSaving] = useState(false);

  // Partner data loads after authentication; keep the form in sync when it arrives.
  useEffect(() => {
    if (!partner) return;
    setDisplayName(partner.display_name || "");
    setCompanyName(partner.company_name || "");
    setPhone(partner.phone || "");
    setWhatsapp(partner.whatsapp_number || "");
    setPayoutMethod(partner.payout_method || "moncash");
    setMoncash(partner.moncash_number || "");
    setNatcash(partner.natcash_number || "");
  }, [partner]);

  const handleSave = async () => {
    if (!partner?.id) return;
    setSaving(true);
    try {
      await partnerPortalService.updatePartnerSettings(partner.id, {
        display_name: displayName.trim(),
        company_name: companyName.trim() || null,
        phone: phone.trim() || null,
        whatsapp_number: whatsapp.trim() || null,
        payout_method: payoutMethod as any,
        moncash_number: moncash.trim() || null,
        natcash_number: natcash.trim() || null,
      });
      toast.success("Paramètres partenaire enregistrés !");
      await refresh();
    } catch (err: any) {
      toast.error(err?.message || "Erreur lors de la sauvegarde.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <SettingsIcon className="h-5 w-5 text-primary" />
            Profil & Paramètres de retrait
          </CardTitle>
          <CardDescription className="text-xs">
            Rôles attribués par WESD Systems et coordonnées de versement.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2 pb-2 border-b">
            <span className="text-xs font-semibold text-muted-foreground mr-1">Rôles actifs :</span>
            {roles.filter((r) => r.is_enabled).map((r) => (
              <Badge key={r.id} variant="secondary" className="capitalize">
                {partnerRoleLabel(r.role_type)}
              </Badge>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Nom affiché</Label>
              <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Société / Agence</Label>
              <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Téléphone</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>WhatsApp</Label>
              <Input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t">
            <div className="space-y-1.5">
              <Label>Méthode préférée</Label>
              <select
                value={payoutMethod}
                onChange={(e) => setPayoutMethod(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="moncash">MonCash</option>
                <option value="natcash">NatCash</option>
                <option value="bank_transfer">Virement bancaire</option>
                <option value="paypal">PayPal</option>
                <option value="wise">Wise</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Numéro MonCash</Label>
              <Input value={moncash} onChange={(e) => setMoncash(e.target.value)} placeholder="+509 ..." />
            </div>
            <div className="space-y-1.5">
              <Label>Numéro NatCash</Label>
              <Input value={natcash} onChange={(e) => setNatcash(e.target.value)} placeholder="+509 ..." />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <Button onClick={handleSave} disabled={saving} className="gap-1.5 font-bold">
              <Save className="h-4 w-4" />
              {saving ? "Enregistrement..." : "Enregistrer"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
