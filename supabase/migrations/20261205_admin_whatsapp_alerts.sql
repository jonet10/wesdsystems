-- ════════════════════════════════════════════════════════════════════════════
-- WESD SYSTEMS — Alertes WhatsApp du super administrateur
-- Date: 2026-12-05
--
-- Ajoute les clés de configuration utilisées par le tableau de bord admin
-- (Paramètres → WhatsApp) pour relayer les notifications importantes vers le
-- WhatsApp de l'administrateur via la passerelle globale déjà configurée.
--
-- Aucune nouvelle table : les valeurs vivent dans app_config et sont lues via
-- la RPC get_app_config. Le secret de la passerelle n'est jamais exposé ici.
-- ════════════════════════════════════════════════════════════════════════════

INSERT INTO public.app_config (key, value, description) VALUES
  (
    'admin_whatsapp_enabled',
    'false',
    'Active l''envoi des notifications super admin vers WhatsApp (true/false)'
  ),
  (
    'admin_whatsapp_number',
    '',
    'Numéro WhatsApp du super administrateur au format international sans + (ex: 50938073835)'
  ),
  (
    'admin_whatsapp_events',
    'subscription_request,subscription_paid,partner_application,payout_request,manual_payment_request',
    'Types de notifications relayés sur WhatsApp, séparés par des virgules'
  )
ON CONFLICT (key) DO NOTHING;
