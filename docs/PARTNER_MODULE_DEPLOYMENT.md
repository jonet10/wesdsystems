# GUIDE DE DÉPLOIEMENT — MODULE PARTENAIRE WESD SYSTEMS

> **Important :** Aucun déploiement en production n'a été effectué automatiquement. Suivez ces étapes après validation.

---

## 1. BASE DE DONNÉES SUPABASE (OBLIGATOIRE AVANT FRONTEND)

1. Ouvrir le **SQL Editor** de votre projet Supabase (Staging puis Production).
2. Exécuter la migration idempotente :
   `supabase/migrations/20261215_partner_platform_restructure.sql`
3. Vérifier que les tables suivantes sont présentes et ont RLS activé :
   - `partner_roles`
   - `partner_commission_rules`
   - `partner_businesses`
   - `business_owner_invitations`
   - `partner_leads`
   - `partner_sales`
   - `partner_support_tickets`
   - `partner_audit_logs`
4. Vérifier que les RPC suivantes existent :
   - `partner_create_client_business(jsonb)`
   - `set_partner_business_access(uuid, uuid, text, jsonb)`
   - `request_partner_payout(numeric, text, jsonb, text)`
   - `process_partner_payout_request(uuid, text, text)`
   - `record_partner_commission_from_payment(uuid, uuid, text, numeric, text, text, uuid)`
   - `admin_set_partner_roles(uuid, text[])`

---

## 2. INTÉGRATION WEBHOOK / PAIEMENTS D'ABONNEMENT

Lorsque votre endpoint de confirmation MonCash, PayPal ou validation manuelle encaisse un paiement d'abonnement :
- Appeler côté serveur (avec `service_role`) :
  ```sql
  SELECT public.record_partner_commission_from_payment(
    p_business_id,
    p_subscription_id,
    p_payment_reference,
    p_amount,
    p_currency_code,
    'initial_payment', -- ou 'renewal' / 'upgrade'
    p_payment_id
  );
  ```
- Cela garantit qu'aucune commission n'est générée sans encaissement réel et qu'aucun doublon ne peut être créé.

---

## 3. DÉPLOIEMENT FRONTEND (VERCEL)

1. Vérifier le build local :
   ```bash
   npx tsc --noEmit
   npm run build
   ```
2. Pousser sur Git et déployer via Vercel une fois la migration SQL appliquée sur Supabase.
