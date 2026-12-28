import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CheckCircle2, QrCode, RefreshCw, Smartphone, Unplug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { whatsappService } from "@/modules/pharmacy/services/whatsappService";

type Props = {
  businessId: string | null | undefined;
  title?: string;
  description?: string;
};

export function WhatsAppSessionConnect({ businessId, title, description }: Props) {
  const [sessionStatus, setSessionStatus] = useState("disconnected");
  const [activeSessionName, setActiveSessionName] = useState("");
  const [connectedPhone, setConnectedPhone] = useState("");
  const [qrCode, setQrCode] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [loading, setLoading] = useState(false);

  const loadSessionStatus = async () => {
    if (!businessId) return;
    setLoading(true);
    try {
      const res = await whatsappService.getSessionStatus(businessId);
      if (res.sessionName) setActiveSessionName(res.sessionName);
      if (res.status) setSessionStatus(res.status);
      if (res.connectedPhone) setConnectedPhone(res.connectedPhone);
      if (res.prete) setQrCode(null);
      if (!res.success && res.errorMessage) {
        // keep status visible but don't spam toast on passive load
        console.warn("[WhatsAppSessionConnect]", res.errorMessage);
      }
    } catch (e) {
      console.warn("[WhatsAppSessionConnect] status error", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessionStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessId]);

  const handleConnect = async () => {
    if (!businessId) return;
    setConnecting(true);
    try {
      const res = await whatsappService.connectSession(businessId);
      if (res.sessionName) setActiveSessionName(res.sessionName);
      if (res.status) setSessionStatus(res.status);
      if (res.connectedPhone) setConnectedPhone(res.connectedPhone);
      setQrCode(res.qrCode ?? null);
      if (res.errorMessage) {
        toast.error(res.errorMessage);
      } else if (res.prete) {
        toast.success("Ce numéro WhatsApp est déjà connecté.");
      } else {
        toast.info("Scannez le QR code avec WhatsApp sur le téléphone de l'entreprise.");
      }
    } catch (e: any) {
      toast.error("Erreur de connexion : " + (e?.message || "inconnue"));
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (!businessId) return;
    if (!window.confirm("Déconnecter le numéro WhatsApp de cette entreprise ?")) return;
    setDisconnecting(true);
    try {
      const res = await whatsappService.disconnectSession(businessId);
      if (res.success) {
        toast.success("Numéro WhatsApp déconnecté.");
        setQrCode(null);
        setConnectedPhone("");
        setSessionStatus("disconnected");
      } else {
        toast.error(res.errorMessage || "Déconnexion impossible.");
      }
    } catch (e: any) {
      toast.error("Erreur : " + (e?.message || "inconnue"));
    } finally {
      setDisconnecting(false);
    }
  };

  useEffect(() => {
    if (!businessId || !qrCode) return;
    if (sessionStatus === "ready" || sessionStatus === "disconnected") return;
    const timer = window.setInterval(async () => {
      const res = await whatsappService.getSessionStatus(businessId);
      if (res.success) {
        if (res.status) setSessionStatus(res.status);
        if (res.connectedPhone) setConnectedPhone(res.connectedPhone);
        if (res.prete) {
          setQrCode(null);
          toast.success("WhatsApp de l'entreprise connecté !");
        }
      }
    }, 4000);
    return () => window.clearInterval(timer);
  }, [businessId, qrCode, sessionStatus]);

  const isReady = sessionStatus === "ready";
  const isWaiting = ["initializing", "qr_ready", "authenticating", "action_required"].includes(sessionStatus);

  return (
    <Card className="shadow-sm border border-border/60">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Smartphone className="w-5 h-5 text-primary" />
          {title || "Connexion WhatsApp de l'entreprise"}
        </CardTitle>
        <CardDescription>
          {description || "Connectez le propre numéro WhatsApp de cette entreprise. Les reçus et messages partiront de ce numéro (session dédiée)."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg border bg-muted/30">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              {isReady ? (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-600">
                  <CheckCircle2 className="w-4 h-4" /> Connecté
                </span>
              ) : isWaiting ? (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-600">
                  <RefreshCw className="w-4 h-4 animate-spin" /> En attente de scan
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
                  <Unplug className="w-4 h-4" /> Non connecté
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {connectedPhone
                ? `Numéro connecté : ${connectedPhone}`
                : isReady
                  ? "Numéro connecté."
                  : "Aucun numéro connecté. Les envois utiliseront le numéro de la plateforme tant que cette session n'est pas prête."}
            </p>
            {activeSessionName ? (
              <p className="text-[11px] text-muted-foreground/70 font-mono">Session : {activeSessionName}</p>
            ) : null}
          </div>
          <div className="flex gap-2">
            {isReady ? (
              <Button variant="outline" onClick={handleDisconnect} disabled={disconnecting || !businessId} className="gap-2">
                <Unplug className="w-4 h-4" />
                {disconnecting ? "Déconnexion..." : "Déconnecter"}
              </Button>
            ) : (
              <Button onClick={handleConnect} disabled={connecting || !businessId} className="gap-2 bg-primary hover:bg-primary/95 text-white">
                <QrCode className="w-4 h-4" />
                {connecting ? "Préparation..." : "Connecter mon WhatsApp"}
              </Button>
            )}
            <Button variant="ghost" onClick={loadSessionStatus} disabled={loading || !businessId} className="gap-2" title="Actualiser le statut">
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </Button>
          </div>
        </div>

        {qrCode ? (
          <div className="flex flex-col items-center gap-2 p-4 border rounded-lg bg-white">
            <img src={qrCode} alt="QR code WhatsApp de l'entreprise" className="w-56 h-56 object-contain" />
            <p className="text-xs text-muted-foreground text-center">
              Ouvrez WhatsApp → Appareils connectés → Connecter un appareil, puis scannez ce code. Le statut se met à jour automatiquement.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
