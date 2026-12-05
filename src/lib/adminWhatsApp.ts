import { supabase } from "@/lib/supabase";
import { whatsappService } from "@/modules/pharmacy/services/whatsappService";

/**
 * Alertes WhatsApp destinées au super administrateur.
 *
 * Les évènements de la plateforme (demande d'abonnement, demande de
 * partenariat, demande de payout…) créent des notifications en base. En plus
 * de la cloche dans le tableau de bord, l'administrateur peut recevoir le
 * message sur son WhatsApp via la passerelle globale configurée dans
 * Paramètres → WhatsApp.
 */

export const ADMIN_WHATSAPP_EVENT_LABELS: Record<string, string> = {
  subscription_request: "Demande d'abonnement",
  subscription_paid: "Abonnement payé",
  partner_application: "Demande de partenariat",
  payout_request: "Demande de payout",
  manual_payment_request: "Demande de paiement manuel",
};

export const DEFAULT_ADMIN_WHATSAPP_EVENTS = [
  "subscription_request",
  "subscription_paid",
  "partner_application",
  "payout_request",
  "manual_payment_request",
];

export interface AdminWhatsAppSettings {
  enabled: boolean;
  number: string;
  events: string[];
}

export interface AdminWhatsAppNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  created_at?: string;
}

const SENT_STORAGE_PREFIX = "wesd_admin_whatsapp_sent:";
const inFlight = new Set<string>();

function formatMessage(message: string): string {
  return (message || "").replace(/\\n/g, "\n");
}

export function parseAdminWhatsAppSettings(
  config: Record<string, string | null | undefined>
): AdminWhatsAppSettings {
  const eventsValue = (config.admin_whatsapp_events || "").trim();
  const events = eventsValue
    ? eventsValue
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)
    : DEFAULT_ADMIN_WHATSAPP_EVENTS;

  return {
    enabled: config.admin_whatsapp_enabled === "true",
    number: (config.admin_whatsapp_number || "").trim(),
    events,
  };
}

export function serializeAdminWhatsAppEvents(events: string[]): string {
  return Array.from(new Set(events)).join(",");
}

function hasAlreadyBeenSent(notificationId: string): boolean {
  try {
    return localStorage.getItem(`${SENT_STORAGE_PREFIX}${notificationId}`) === "1";
  } catch {
    return false;
  }
}

function rememberAsSent(notificationId: string) {
  try {
    localStorage.setItem(`${SENT_STORAGE_PREFIX}${notificationId}`, "1");
  } catch {
    // localStorage indisponible : l'anti-doublon reste assuré par `inFlight`.
  }
}

export function buildAdminWhatsAppMessage(
  notification: AdminWhatsAppNotification,
  targetPath?: string | null
): string {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://www.wesdsystems.store";
  const link = targetPath ? `\n\n👉 ${origin}${targetPath}` : "";

  return `🔔 ${notification.title}\n\n${formatMessage(notification.message)}${link}`;
}

/**
 * Envoie une alerte WhatsApp à l'administrateur pour une notification donnée.
 * Retourne `success: false` lorsque l'envoi est désactivé : ce n'est pas une
 * erreur, l'alerte in-app reste disponible.
 */
export async function sendAdminWhatsAppAlert(
  notification: AdminWhatsAppNotification,
  targetPath?: string | null
): Promise<{ success: boolean; skipped?: boolean; errorMessage?: string }> {
  if (!notification?.id) return { success: false, skipped: true, errorMessage: "Notification sans identifiant." };
  if (hasAlreadyBeenSent(notification.id)) return { success: true, skipped: true };
  if (inFlight.has(notification.id)) return { success: false, skipped: true };
  inFlight.add(notification.id);

  try {
    const { data, error } = await supabase.rpc("get_app_config");
    if (error) throw error;

    const config = (data || {}) as Record<string, string>;
    const settings = parseAdminWhatsAppSettings(config);
    if (!settings.enabled) return { success: false, skipped: true };

    if (config.whatsapp_global_enabled === "false") {
      return { success: false, skipped: true, errorMessage: "WhatsApp désactivé sur la plateforme." };
    }

    const recipient = settings.number.replace(/\D/g, "");
    if (!recipient || recipient.length < 8) {
      return { success: false, skipped: true, errorMessage: "Numéro WhatsApp de l'administrateur manquant." };
    }

    if (!settings.events.includes(notification.type)) {
      return { success: false, skipped: true };
    }

    let apiUrl = config.whatsapp_global_api_url || "";
    if (!apiUrl || apiUrl === "default") apiUrl = "http://localhost:3000";

    const provider = whatsappService.getProvider(config.whatsapp_global_provider || "openwa");
    const result = await provider.sendMessage(
      apiUrl,
      config.whatsapp_global_api_key || "",
      recipient,
      buildAdminWhatsAppMessage(notification, targetPath),
      config.whatsapp_global_session_name || "default"
    );

    if (result.success) rememberAsSent(notification.id);
    return result;
  } catch (error: any) {
    return { success: false, errorMessage: error?.message || "Envoi WhatsApp impossible." };
  } finally {
    inFlight.delete(notification.id);
  }
}

/** Envoi d'un message de test depuis la page Paramètres → WhatsApp. */
export async function sendAdminWhatsAppTest(): Promise<{
  success: boolean;
  errorMessage?: string;
}> {
  try {
    const { data, error } = await supabase.rpc("get_app_config");
    if (error) throw error;

    const config = (data || {}) as Record<string, string>;
    const settings = parseAdminWhatsAppSettings(config);
    const recipient = settings.number.replace(/\D/g, "");
    if (!recipient) {
      return { success: false, errorMessage: "Renseignez d'abord le numéro WhatsApp de l'administrateur." };
    }
    if (config.whatsapp_global_enabled === "false") {
      return { success: false, errorMessage: "WhatsApp est désactivé sur la plateforme." };
    }

    let apiUrl = config.whatsapp_global_api_url || "";
    if (!apiUrl || apiUrl === "default") apiUrl = "http://localhost:3000";

    const provider = whatsappService.getProvider(config.whatsapp_global_provider || "openwa");
    return await provider.sendMessage(
      apiUrl,
      config.whatsapp_global_api_key || "",
      recipient,
      "✅ Test réussi : les alertes WhatsApp de Wesd Systems sont bien configurées.",
      config.whatsapp_global_session_name || "default"
    );
  } catch (error: any) {
    return { success: false, errorMessage: error?.message || "Envoi WhatsApp impossible." };
  }
}
