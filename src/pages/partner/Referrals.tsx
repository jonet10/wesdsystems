import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Copy, ExternalLink, Megaphone, QrCode } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { usePartnerData } from "./PartnerDataContext";
import { toast } from "sonner";

export default function PartnerReferrals() {
  const { partner, referrals } = usePartnerData();
  const [qrCode, setQrCode] = useState("");

  const referralUrl =
    partner?.referral_url ||
    (partner?.referral_code ? `https://wesdsystems.store/register?ref=${partner.referral_code}` : "");

  useEffect(() => {
    if (!referralUrl) return;
    QRCode.toDataURL(referralUrl, { width: 220, margin: 1 })
      .then(setQrCode)
      .catch(() => setQrCode(""));
  }, [referralUrl]);

  const copyText = async (text: string, msg: string) => {
    await navigator.clipboard.writeText(text);
    toast.success(msg);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-border/60">
          <CardHeader>
            <CardTitle className="text-base font-bold">Lien & Code de parrainage</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-2">
              <Input readOnly value={referralUrl} className="font-mono text-xs" />
              <Button variant="outline" size="icon" onClick={() => void copyText(referralUrl, "Lien copié.")}>
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            <Button variant="outline" onClick={() => window.open(referralUrl, "_blank")} className="gap-1.5 text-xs">
              <ExternalLink className="h-4 w-4" /> Ouvrir le lien
            </Button>

            <div className="grid grid-cols-2 gap-4 pt-3 border-t text-xs">
              <div>
                <p className="text-muted-foreground">Total clics</p>
                <p className="text-xl font-black">{referrals.reduce((s, r) => s + Number(r.clicks || 0), 0)}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Inscriptions</p>
                <p className="text-xl font-black">{referrals.reduce((s, r) => s + Number(r.signups || 0), 0)}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60">
          <CardHeader>
            <CardTitle className="text-base font-bold flex items-center gap-2">
              <QrCode className="h-4 w-4 text-primary" /> QR Code Partenaire
            </CardTitle>
          </CardHeader>
          <CardContent>
            {qrCode ? (
              <img src={qrCode} alt="QR Parrainage" className="h-48 w-48 rounded-xl border bg-white p-2" />
            ) : (
              <p className="text-xs text-muted-foreground">QR Code indisponible.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            title: "Pitch WhatsApp / Direct",
            body: `Gérez votre Bar, Hôtel, Pharmacie, Salon ou Boutique avec WESD Systems (Multi-succursales, MonCash, POS & Rapports). Démarrez ici : ${referralUrl}`,
          },
          {
            title: "Message Réseaux Sociaux",
            body: `Digitalisez votre entreprise en Haïti et à l'international avec WESD Systems ! Essai rapide via mon lien partenaire : ${referralUrl}`,
          },
          {
            title: "Checklist d'accompagnement",
            body: "1. Créez l'entreprise depuis votre portail. 2. Transmettez le lien d'invitation sécurisé au propriétaire. 3. Accompagnez le paramétrage et suivez l'abonnement.",
          },
        ].map((item) => (
          <Card key={item.title} className="border-border/60">
            <CardHeader>
              <CardTitle className="text-sm font-bold flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-primary" /> {item.title}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea readOnly rows={4} value={item.body} className="text-xs" />
              <Button variant="outline" size="sm" className="w-full text-xs" onClick={() => void copyText(item.body, "Texte copié.")}>
                <Copy className="h-3.5 w-3.5 mr-1.5" /> Copier
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
