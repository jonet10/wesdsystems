-- ════════════════════════════════════════════════════════════════════════════
-- WESD SYSTEMS — Accès super admin aux demandes de partenariat
-- Date: 2026-12-05
--
-- Constat : la table public.partners renvoie 0 ligne au super administrateur
-- alors que les demandes existent (les notifications et les audits sont bien
-- créés). Les policies d'origine sur public.partners n'ont visiblement pas été
-- appliquées sur l'environnement de production, ce qui vide la file de
-- validation et empêche l'ouverture d'une demande depuis une notification.
--
-- Cette migration réinstalle des policies permissives et idempotentes :
--   • le super admin voit et gère toutes les demandes ;
--   • un partenaire voit sa propre fiche ;
--   • un établissement parrainé voit la fiche de son partenaire.
--
-- Les helpers current_user_role() / current_user_business_id() sont des
-- fonctions SECURITY DEFINER qui évitent les boucles de récursion RLS.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;

-- Lecture : super admin, partenaire lui-même, établissement parrainé.
DROP POLICY IF EXISTS "partners readable" ON public.partners;
CREATE POLICY "partners readable" ON public.partners
  FOR SELECT
  USING (
    public.current_user_role() = 'super_admin'
    OR user_id = auth.uid()
    OR EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.referred_by_partner_id = partners.id
        AND b.id = public.current_user_business_id()
    )
  );

-- Gestion complète réservée au super admin.
DROP POLICY IF EXISTS "partners manage" ON public.partners;
CREATE POLICY "partners manage" ON public.partners
  FOR ALL
  USING (public.current_user_role() = 'super_admin')
  WITH CHECK (public.current_user_role() = 'super_admin');

-- Un partenaire peut compléter sa propre fiche (sans changer de propriétaire).
DROP POLICY IF EXISTS "partner application self access" ON public.partners;
CREATE POLICY "partner application self access" ON public.partners
  FOR SELECT
  USING (
    user_id = auth.uid()
    OR public.current_user_role() = 'super_admin'
  );

DROP POLICY IF EXISTS "partner application self insert" ON public.partners;
CREATE POLICY "partner application self insert" ON public.partners
  FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Nettoyage de la demande de test créée pendant la recette des notifications.
DELETE FROM public.partners
WHERE email = 'test-routage@example.com'
  AND display_name = 'PARTENAIRE TEST ROUTAGE';
