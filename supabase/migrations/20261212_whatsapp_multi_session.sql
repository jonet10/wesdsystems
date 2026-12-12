-- ============================================================================
-- WhatsApp multi-sessions : un numéro d'envoi par entreprise
-- ----------------------------------------------------------------------------
-- Chaque entreprise peut désormais disposer de sa propre session WhatsApp sur
-- la passerelle OpenWA Central. Le nom de session est stocké dans
-- `pharmacy_whatsapp_settings.session_name` (déjà existant) ; les colonnes
-- ci-dessous conservent l'état de connexion affiché dans Paramètres → WhatsApp.
--
-- Session vide / 'default'  => repli sur la session plateforme.
-- Session 'wesd-xxxxxxxx'  => session dédiée de l'entreprise.
-- ============================================================================

ALTER TABLE public.pharmacy_whatsapp_settings
  ADD COLUMN IF NOT EXISTS session_status text DEFAULT 'disconnected',
  ADD COLUMN IF NOT EXISTS connected_phone text,
  ADD COLUMN IF NOT EXISTS session_connected_at timestamptz;

COMMENT ON COLUMN public.pharmacy_whatsapp_settings.session_name IS
  'Nom de la session WhatsApp dédiée à l''entreprise (vide/default = session plateforme).';
COMMENT ON COLUMN public.pharmacy_whatsapp_settings.session_status IS
  'Dernier statut connu de la session dédiée : disconnected, qr_ready, initializing, authenticating, ready, failed.';
COMMENT ON COLUMN public.pharmacy_whatsapp_settings.connected_phone IS
  'Numéro WhatsApp réellement connecté pour cette entreprise (renseigné après scan du QR).';
COMMENT ON COLUMN public.pharmacy_whatsapp_settings.session_connected_at IS
  'Date de la dernière connexion réussie de la session dédiée.';

-- La session historique de la plateforme s'appelle « central » sur OpenWA.
UPDATE public.app_config
SET value = 'central', updated_at = now()
WHERE key = 'whatsapp_global_session_name'
  AND (value IS NULL OR value = '' OR value = 'default');
