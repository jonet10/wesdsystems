import type { ReceiptData } from "@/components/printing/ReceiptTemplate";
import { supabase } from "@/lib/supabase";
import { whatsappService } from "@/modules/pharmacy/services/whatsappService";
import { format as formatDate } from "date-fns";
import { fr } from "date-fns/locale";

/**
 * Envoi du reçu de caisse au client par WhatsApp.
 *
 * Le reçu est envoyé en texte (pas en PDF) pour rester compatible avec toutes
 * les passerelles supportées (OpenWA, UltraMsg, Meta Cloud, Twilio) et pour
 * fonctionner même avec une connexion faible.
 */

export interface WhatsAppReceiptItem {
  name: string;
  quantity: number;
  price: number;
  total: number;
}

export interface WhatsAppReceiptPayload {
  businessName: string;
  businessAddress?: string | null;
  businessPhone?: string | null;
  receiptNumber: string;
  date: string | Date;
  clientName?: string | null;
  items: WhatsAppReceiptItem[];
  subtotal: number;
  discount?: number;
  tax?: number;
  total: number;
  paymentMethod: string;
  currencyCode: string;
  footerMessage?: string | null;
  policyMessage?: string | null;
}

export interface WhatsAppReceiptSettings {
  enabled: boolean;
  signature: string;
}

export interface SendReceiptResult {
  success: boolean;
  errorMessage?: string;
}

function formatAmount(amount: number, currencyCode: string): string {
  const value = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  const formatted = new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return `${formatted} ${currencyCode || ""}`.trim();
}

function formatReceiptDate(value: string | Date): string {
  try {
    return formatDate(new Date(value), "dd/MM/yyyy 'à' HH:mm", { locale: fr });
  } catch {
    return new Date().toLocaleString("fr-FR");
  }
}

export function buildReceiptWhatsAppMessage(
  payload: WhatsAppReceiptPayload,
  signature?: string | null
): string {
  const lines: string[] = [];
  const currency = payload.currencyCode || "HTG";

  lines.push(`🧾 *REÇU ${payload.receiptNumber || "—"}*`);
  lines.push(`*${payload.businessName || "Établissement"}*`);
  if (payload.businessAddress) lines.push(payload.businessAddress);
  if (payload.businessPhone) lines.push(`Tél : ${payload.businessPhone}`);
  lines.push("");
  lines.push(`Date : ${formatReceiptDate(payload.date)}`);
  if (payload.clientName) lines.push(`Client : ${payload.clientName}`);
  lines.push("");
  lines.push("*Articles*");

  if (!payload.items.length) {
    lines.push("—");
  } else {
    payload.items.forEach((item, index) => {
      lines.push(`${index + 1}. ${item.name}`);
      lines.push(
        `   ${item.quantity} × ${formatAmount(item.price, currency)} = ${formatAmount(
          item.total,
          currency
        )}`
      );
    });
  }

  lines.push("");
  lines.push(`Sous-total : ${formatAmount(payload.subtotal, currency)}`);
  if (Number(payload.discount || 0) > 0) {
    lines.push(`Remise : -${formatAmount(Number(payload.discount), currency)}`);
  }
  if (Number(payload.tax || 0) > 0) {
    lines.push(`Taxe : ${formatAmount(Number(payload.tax), currency)}`);
  }
  lines.push(`*TOTAL : ${formatAmount(payload.total, currency)}*`);
  lines.push(`Paiement : ${payload.paymentMethod || "—"}`);
  lines.push("");

  const businessFooter = (payload.footerMessage || "").trim();
  const platformMessage = (signature || "").trim();
  let closing = businessFooter;
  if (platformMessage) {
    if (!closing) closing = platformMessage;
    else if (platformMessage.includes(closing)) closing = platformMessage;
    else if (!closing.includes(platformMessage)) closing = `${closing}\n${platformMessage}`;
  }
  if (closing) lines.push(closing);
  if (payload.policyMessage) lines.push(payload.policyMessage);

  lines.push("");
  lines.push("Reçu envoyé via WesdSystems");

  return lines.join("\n");
}

export function receiptDataToWhatsAppPayload(data: ReceiptData): WhatsAppReceiptPayload {
  return {
    businessName: data.business.name,
    businessAddress: data.business.address,
    businessPhone: data.business.phone,
    receiptNumber: String(data.transaction.invoiceNumber || "—"),
    date: data.transaction.date,
    clientName: data.transaction.clientName,
    items: (data.items || []).map((item) => ({
      name: item.name,
      quantity: Number(item.quantity || 0),
      price: Number(item.price || 0),
      total: Number(item.total || 0),
    })),
    subtotal: Number(data.totals.subtotal || 0),
    discount: Number(data.totals.discount || 0),
    tax: Number(data.totals.tax || 0),
    total: Number(data.totals.total || 0),
    paymentMethod: data.payment.method,
    currencyCode: data.currencyCode,
    footerMessage: data.business.receipt_footer_message,
    policyMessage: data.business.receipt_policy_message,
  };
}

/**
 * Normalise un numéro saisi par le caissier.
 * - supprime les espaces, tirets et le « + » international ;
 * - convertit « 00 » en numéro international ;
 * - ajoute l'indicatif haïtien (509) aux numéros locaux à 8 chiffres.
 */
export function normalizeWhatsAppPhone(value: string, defaultCountryCode = "509"): string {
  let digits = (value || "").trim();
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (digits.startsWith("00")) digits = digits.slice(2);
  digits = digits.replace(/\D/g, "");

  if (digits.length === 8 && defaultCountryCode) {
    digits = `${defaultCountryCode}${digits}`;
  }

  return digits;
}

export function isValidWhatsAppPhone(value: string): boolean {
  const digits = normalizeWhatsAppPhone(value);
  return digits.length >= 8 && digits.length <= 15;
}

export async function getWhatsAppReceiptSettings(): Promise<WhatsAppReceiptSettings> {
  const { data } = await supabase.rpc("get_app_config");
  const config = (data || {}) as Record<string, string>;

  return {
    enabled:
      config.whatsapp_receipt_enabled !== "false" &&
      config.whatsapp_global_enabled !== "false",
    signature: (config.whatsapp_receipt_message || "").trim(),
  };
}

export async function sendReceiptWhatsApp(options: {
  recipient: string;
  payload: WhatsAppReceiptPayload;
  businessId?: string | null;
  signature?: string | null;
}): Promise<SendReceiptResult> {
  const phone = normalizeWhatsAppPhone(options.recipient);
  if (!isValidWhatsAppPhone(phone)) {
    return {
      success: false,
      errorMessage: "Numéro WhatsApp invalide. Utilisez le format international (ex : 50938073835).",
    };
  }

  try {
    const { data, error } = await supabase.rpc("get_app_config");
    if (error) throw error;

    const config = (data || {}) as Record<string, string>;

    if (config.whatsapp_global_enabled === "false") {
      return {
        success: false,
        errorMessage: "WhatsApp est désactivé sur la plateforme.",
      };
    }
    if (config.whatsapp_receipt_enabled === "false") {
      return {
        success: false,
        errorMessage: "L'envoi du reçu au client est désactivé dans les paramètres.",
      };
    }

    let apiUrl = config.whatsapp_global_api_url || "";
    // Si l'URL n'est pas définie, on utilise le serveur local par défaut
    // (passerelle fournie avec WESD sur le port 3000). En production, il faut
    // renseigner ici l'URL publique de la passerelle WhatsApp (ex:
    // https://openwa-central-147-224-142-108.sslip.io ou votre propre instance).
    if (apiUrl === "default") {
      apiUrl = "http://localhost:3000";
    }
    if (!apiUrl || apiUrl.includes("example.com")) {
      return {
        success: false,
        errorMessage:
          "La passerelle WhatsApp n'est pas configurée. Renseignez l'URL de l'API dans Paramètres → WhatsApp. " +
          "En production, remplacez la valeur par défaut par l'URL de votre passerelle " +
          "(ex: https://openwa-central-147-224-142-108.sslip.io ou votre instance personnelle).",
      };
    }

    // Configuration propre à l'entreprise (numéro/session dédiés) : prioritaire
    // sur la passerelle globale, avec repli sur cette dernière si absente.
    let businessSettings: any = null;
    if (options.businessId) {
      const { data } = await supabase
        .from("pharmacy_whatsapp_settings")
        .select("*")
        .eq("business_id", options.businessId)
        .maybeSingle();
      businessSettings = data || null;
    }

    const useBusinessGateway = !!(
      businessSettings?.api_url && businessSettings.api_url !== "default"
    );
    if (useBusinessGateway) {
      apiUrl = businessSettings.api_url;
    }
    const providerName =
      businessSettings?.provider || config.whatsapp_global_provider || "openwa";
    const apiKey =
      (useBusinessGateway ? businessSettings?.api_key : null) ||
      config.whatsapp_global_api_key ||
      businessSettings?.api_key ||
      "";
    const sessionName =
      businessSettings?.session_name && businessSettings.session_name !== "default"
        ? businessSettings.session_name
        : (config.whatsapp_global_session_name || "default");

    const signature =
      (options.signature || config.whatsapp_receipt_message || "").trim() || null;
    const message = buildReceiptWhatsAppMessage(options.payload, signature);

    const provider = whatsappService.getProvider(providerName);
    const result = await provider.sendMessage(
      apiUrl,
      apiKey,
      phone,
      message,
      sessionName,
      options.businessId || undefined
    );

    if (options.businessId) {
      try {
        await supabase.from("pharmacy_whatsapp_logs").insert({
          business_id: options.businessId,
          recipient: phone,
          message,
          type: "receipt_customer",
          status: result.success ? "sent" : "failed",
          error_message: result.errorMessage || null,
        });
      } catch {
        // Le journal est informatif : un échec d'écriture ne doit pas bloquer l'envoi.
      }
    }

    return result;
  } catch (error: any) {
    return {
      success: false,
      errorMessage: error?.message || "Envoi WhatsApp impossible.",
    };
  }
}
