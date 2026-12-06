import { useEffect, useMemo, useState } from "react";
import { Loader2, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";

import type { ReceiptData } from "@/components/printing/ReceiptTemplate";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  buildReceiptWhatsAppMessage,
  getWhatsAppReceiptSettings,
  isValidWhatsAppPhone,
  normalizeWhatsAppPhone,
  receiptDataToWhatsAppPayload,
  sendReceiptWhatsApp,
} from "@/lib/whatsappReceipt";

interface SendReceiptWhatsAppButtonProps {
  data: ReceiptData;
  defaultPhone?: string | null;
  businessId?: string | null;
  className?: string;
}

/**
 * Bouton à placer dans la fenêtre du reçu du POS.
 * Le caissier peut confirmer le numéro du client puis envoyer le reçu en texte.
 */
export function SendReceiptWhatsAppButton({
  data,
  defaultPhone,
  businessId,
  className,
}: SendReceiptWhatsAppButtonProps) {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState(defaultPhone || "");
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [signature, setSignature] = useState("");
  const [sending, setSending] = useState(false);

  const payload = useMemo(() => receiptDataToWhatsAppPayload(data), [data]);
  const message = useMemo(
    () => buildReceiptWhatsAppMessage(payload, signature),
    [payload, signature]
  );

  useEffect(() => {
    let active = true;
    getWhatsAppReceiptSettings()
      .then((settings) => {
        if (!active) return;
        setEnabled(settings.enabled);
        setSignature(settings.signature);
      })
      .catch(() => {
        if (active) setEnabled(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setPhone(defaultPhone || "");
  }, [defaultPhone]);

  if (enabled === false) return null;

  const handleSend = async () => {
    if (!isValidWhatsAppPhone(phone)) {
      toast.error("Numéro WhatsApp invalide. Exemple : 50938073835.");
      return;
    }

    setSending(true);
    try {
      const result = await sendReceiptWhatsApp({
        recipient: phone,
        payload,
        businessId,
        signature,
      });

      if (result.success) {
        toast.success(`Reçu envoyé sur WhatsApp au ${normalizeWhatsAppPhone(phone)}.`);
        setOpen(false);
      } else {
        toast.error(result.errorMessage || "L'envoi WhatsApp a échoué.");
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className={
          className ||
          "gap-2 border-emerald-300 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
        }
        onClick={() => setOpen(true)}
      >
        <MessageCircle className="h-4 w-4" />
        WhatsApp
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5 text-emerald-600" />
              Envoyer le reçu par WhatsApp
            </DialogTitle>
            <DialogDescription>
              Le client reçoit le détail de son achat directement dans WhatsApp.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="whatsapp-receipt-phone">Numéro WhatsApp du client</Label>
              <Input
                id="whatsapp-receipt-phone"
                type="tel"
                inputMode="tel"
                placeholder="ex : 50938073835"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                autoFocus
              />
              <p className="text-xs text-muted-foreground">
                Format international sans le « + ». Un numéro local à 8 chiffres reçoit
                automatiquement l'indicatif 509.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Aperçu du message</Label>
              <pre className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg border border-border bg-muted/30 p-3 text-xs leading-relaxed text-foreground">
                {message}
              </pre>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button
              type="button"
              onClick={handleSend}
              disabled={sending}
              className="gap-2 bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {sending ? "Envoi..." : "Envoyer le reçu"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export default SendReceiptWhatsAppButton;
