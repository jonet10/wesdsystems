-- ════════════════════════════════════════════════════════════════════════════
-- WESD SYSTEMS — Reçu client par WhatsApp
-- Date: 2026-12-07
--
-- 1. Autorise le type `receipt_customer` dans les journaux WhatsApp.
-- 2. Ajoute les réglages plateforme pour l'envoi du reçu au client.
-- ════════════════════════════════════════════════════════════════════════════

-- ─── 1. Élargir la contrainte de type des journaux WhatsApp ───
DO $$
DECLARE
  constraint_row RECORD;
BEGIN
  IF to_regclass('public.pharmacy_whatsapp_logs') IS NOT NULL THEN
    FOR constraint_row IN
      SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'public.pharmacy_whatsapp_logs'::regclass
        AND contype = 'c'
        AND pg_get_constraintdef(oid) LIKE '%type%'
    LOOP
      EXECUTE format(
        'ALTER TABLE public.pharmacy_whatsapp_logs DROP CONSTRAINT %I',
        constraint_row.conname
      );
    END LOOP;

    ALTER TABLE public.pharmacy_whatsapp_logs
      ADD CONSTRAINT pharmacy_whatsapp_logs_type_check
      CHECK (type IN (
        'test', 'daily_report', 'weekly_report', 'monthly_report',
        'low_stock', 'expiry', 'sales_alert', 'register_open',
        'register_close', 'void_alert', 'return_alert', 'receipt_customer'
      ));
  END IF;
END $$;

-- ─── 2. Réglages plateforme du reçu WhatsApp ───
INSERT INTO public.app_config (key, value, description) VALUES
  (
    'whatsapp_receipt_enabled',
    'true',
    'Affiche le bouton d envoi du reçu client par WhatsApp sur les reçus de caisse (true/false)'
  ),
  (
    'whatsapp_receipt_message',
    'Merci pour votre confiance. Conservez ce reçu pour tout échange.',
    'Message de remerciement ajouté à la fin du reçu WhatsApp envoyé au client'
  )
ON CONFLICT (key) DO NOTHING;
