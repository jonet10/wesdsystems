# AUDIT COMPLET DU MODULE PARTENAIRE — WESD SYSTEMS

**Date :** 2026-12-15  
**Périmètre :** Frontend (`src/pages/partner/`, `src/pages/admin/partners/`, `src/pages/auth/PartnerRegister.tsx`), Backend/BDD (`supabase/migrations/`, `supabase/functions/`), Sécurité RLS & RPC, Multilingue (`src/locales/`).  
**Statut :** Phase 1 terminée — Constats vérifiés directement dans le code source.

---

## 1. ARCHITECTURE GÉNÉRALE VÉRIFIÉE

| Composant | Réalité vérifiée dans le dépôt |
| :--- | :--- |
| **Frontend** | React 18 + Vite + TypeScript + TailwindCSS + shadcn/ui + React Router v6 (`src/App.tsx`), déployé sur Vercel (`api/` pour endpoints serverless PayPal/MonCash). |
| **Backend & BDD** | Supabase (PostgreSQL, Auth, RLS, RPC PL/pgSQL, Edge Functions Deno dans `supabase/functions/`). |
| **Multilingue** | `i18next` + `react-i18next` (`src/lib/i18n.ts`) configuré pour 4 langues : `fr`, `ht`, `en`, `es` (`src/locales/*.json`). |
| **Devises** | `HTG` et `USD` (plus conversion internationale via `CurrencyContext` et `app_config`). |
| **Paiements abonnements** | MonCash (`api/moncash/subscription/create.ts`, `moncash_subscription_payments`), PayPal (`api/paypal/subscription/`), paiements manuels (`src/pages/admin/ManualPayments.tsx`). |
| **Types d'entreprises** | `src/lib/modules.ts` : `salon`, `pharmacie`, `restaurant` (alias `bar`), `market`, `boutique`, `auto_parts`, `school` (alias `school_payments`), `stationery`, `hardware`, `grocery`. *Note : `businesses_type_check` en SQL (`20260922`) n'inclut pas encore `hardware` et `grocery`.* |

---

## 2. INVENTAIRE DES FICHIERS EXISTANTS

### 2.1. Frontend Partenaire
- `src/pages/auth/PartnerRegister.tsx` (576 lignes) : Formulaire d'inscription publique international (pays, région, réseaux sociaux, MonCash/NatCash/Banque) appelant `supabase.auth.signUp` puis la RPC `submit_partner_application`.
- `src/pages/partner/Dashboard.tsx` (815 lignes) : **Fichier monolithique unique** servant toutes les routes `/partner/*` via un système d'onglets (`dashboard`, `clients`, `subscriptions`, `commissions`, `payouts`, `referrals`, `marketing`, `reports`).
- `src/modules/partner/services/contractService.ts` (195 lignes) : Générateur HTML de contrat (contient une erreur CSS ligne 59 `color = #2d3748`).
- `src/components/dashboard/DashboardSidebar.tsx` (lignes 102-111) : Menu latéral Partenaire (`Tableau de bord`, `Clients`, `Abonnements`, `Commissions`, `Payouts`, `Liens referral`, `Marketing`, `Rapports`).

### 2.2. Frontend Administration WESD (`/admin/partners/*`)
- `src/pages/admin/partners/PartnersLayout.tsx` + `PartnersDataContext.tsx` (365 lignes)
- `src/pages/admin/partners/Overview.tsx`
- `src/pages/admin/partners/Directory.tsx` (336 lignes)
- `src/pages/admin/partners/PartnerDetail.tsx` (963 lignes)
- `src/pages/admin/partners/Applications.tsx`
- `src/pages/admin/partners/Commissions.tsx` (225 lignes)
- `src/pages/admin/partners/Payouts.tsx` (365 lignes)
- `src/pages/admin/partners/Tiers.tsx`
- `src/pages/admin/partners/Settings.tsx` (233 lignes)
- `src/pages/admin/partners/partnerActions.ts` (63 lignes) & `types.ts` (314 lignes)

### 2.3. Base de données, Migrations & Edge Functions
- `supabase/migrations/20260602_partner_ecosystem.sql` (779 lignes) : Tables `partner_tiers`, `partners`, `partner_referrals`, `partner_wallets`, `partner_commissions`, `partner_payout_requests`, `partner_transactions` + triggers + RLS.
- `supabase/migrations/20260605_partner_registration_rls_fix.sql` : Correction RLS inscription.
- `supabase/migrations/20260607_partner_application_workflow.sql` (516 lignes) : Workflow d'approbation, `notifications`, `partner_application_audit_logs`, `review_partner_application()`.
- `supabase/migrations/20261204_admin_partners_payments_pricing_hardening.sql` : Durcissement RPC `review_partner_application`.
- `supabase/migrations/20261205_fix_partners_admin_access.sql` : Policies `partners readable` / `partners manage` pour `super_admin`.
- `supabase/migrations/20261206_partner_registration_international.sql` : Champs internationaux (`country_code`, `country_name`, `region`) et `submit_partner_application(p_payload)`.
- `supabase/functions/contract-email/index.ts` & `supabase/functions/ai-partner-suggestion/index.ts`.

---

## 3. PROBLÈMES CRITIQUES, FAILLES ET LACUNES IDENTIFIÉS

### 3.1. Bugs fonctionnels critiques
1. **Désynchronisation fatale de statut (`'approved'` vs `'active'`) :**
   - `review_partner_application()` (`20260607` / `20261204`) passe le partenaire à `status = 'approved'`.
   - Or `resolve_business_partner_referral()`, `sync_partner_referral_from_profile()` et `record_partner_commission_from_subscription()` dans `20260602_partner_ecosystem.sql` filtrent sur `WHERE status = 'active'`.
   - **Impact :** Les partenaires approuvés ne sont jamais reconnus lors du parrainage et ne reçoivent aucune commission automatique.
2. **Commissions en double et non liées aux encaissements :**
   - Le trigger `trg_partner_commission_from_subscription` se déclenche sur `AFTER INSERT OR UPDATE ON public.business_subscriptions` sans vérifier qu'un paiement réel a été encaissé ni qu'une commission existe déjà pour la période/transaction.
   - Tout `UPDATE` sur `business_subscriptions` (même mineur) génère une nouvelle commission `'renewed'` en double.
   - Les essais gratuits (`trialing`) ou plans non payés ne sont pas filtrés sur `INSERT` pour `fixed_commission_amount` / `one_time_commission_rate`.
3. **Absence de création d'entreprise cliente par le partenaire :**
   - Modèle actuel = uniquement lien de parrainage (`/register?ref=...`).
   - Impossible pour un partenaire de créer une entreprise cliente, d'inviter le propriétaire de façon sécurisée (sans mot de passe connu du partenaire), ni de gérer un portefeuille multi-entreprises façon Shopify Partners.

### 3.2. Failles de sécurité & RLS
1. **Retraits (`partner_payout_requests`) non bornés et double-dépense possible :**
   - La policy `"partner payouts manage"` (`20260602`) autorise `FOR ALL` pour le partenaire sur ses propres demandes : il peut modifier une demande existante (ex: passer `status` à `'paid'` ou changer `requested_amount` après coup) ou demander un montant supérieur à `available_balance` !
   - `available_balance` n'est pas réservé (`pending_balance`) lors de la création de la demande, permettant plusieurs demandes simultanées dépassant le solde disponible.
   - Un partenaire `suspended` peut toujours soumettre des retraits.
2. **Isolation insuffisante entre parrainage et accès opérationnel :**
   - Un partenaire a accès en lecture à `businesses` et `business_subscriptions` via `referred_by_partner_id` sans mécanisme d'autorisation explicite du propriétaire ni de révocation d'accès.
   - Dans `PartnerDashboard.tsx` (ligne 211), la requête `business_subscriptions` ne filtre même pas côté client par les entreprises du partenaire.
3. **Immuabilité financière absente :**
   - Aucune contrainte empêchant la modification directe d'une commission validée ou d'une transaction dans le grand livre (`partner_transactions`).

### 3.3. Lacunes UX / UI & Produit
1. **Interface monolithique (`src/pages/partner/Dashboard.tsx`) :** 815 lignes, mélange d'anglais et de français en dur (non traduit dans les 4 langues `fr`, `ht`, `en`, `es`), aucun graphique d'évolution mensuelle.
2. **Fonctionnalités Shopify Partners manquantes :**
   - Pas de distinction ni cumul des 3 rôles : **Apporteur d'affaires**, **Revendeur**, **Gestionnaire**.
   - Pas de page **Créer une entreprise**, pas de **Prospects (`leads`)**, pas de **Ventes**, pas d'**Assistance/Support**, pas de **Paramètres partenaire**.
   - Pas de fiche entreprise détaillée avec statut d'autorisation, factures autorisées, suivi d'abonnement et historique d'événements.
3. **Administration WESD :**
   - Manque la configuration des taux par rôle (apporteur / revendeur / gestionnaire), le contrôle des autorisations d'accès partenaire→entreprise, et le blocage strict des partenaires suspendus.

---

## 4. RECOMMANDATIONS & PLAN D'ACTION

1. **Phase 2 (Architecture & Modèle)** : Documenter l'architecture cible (`docs/PARTNER_MODULE_ARCHITECTURE.md`) et le modèle relationnel (`docs/PARTNER_MODULE_DATABASE.md`).
2. **Phase 3 (Migrations SQL & Sécurité)** :
   - Corriger le bug `'approved'` / `'active'` de manière rétrocompatible.
   - Ajouter les tables : `partner_roles`, `partner_businesses` (relation N-N avec rôle & `access_status` / `revoked_at`), `partner_leads`, `partner_sales`, `partner_support_tickets`, `partner_commission_rules`.
   - Ajouter les colonnes d'idempotence et de lien transactionnel sur `partner_commissions` (`payment_reference`, `partner_role`, `unique index`).
   - Remplacer les écritures directes sensibles par des RPC `SECURITY DEFINER` validées côté serveur (création idempotente d'entreprise + invitation propriétaire, calcul sécurisé des commissions sur paiement encaissé, demande et validation atomique de retrait avec réservation `pending_balance`, octroi/révocation d'autorisation par le propriétaire, suspension partenaire).
3. **Phase 4 (Frontend Partenaire & Admin)** :
   - Découper `/partner/*` en pages dédiées modulaires et responsive (11 sections prévues), 100% traduites en `fr`, `ht`, `en`, `es`.
   - Enrichir `/admin/partners/*` pour la gouvernance complète (rôles, règles de commission par rôle, contrôle des ventes, retraits, suspension).
4. **Phase 5 (Tests & Validation)** :
   - Suite de tests Vitest couvrant la logique métier, l'isolation multi-tenant, l'idempotence, les 4 langues et les flux critiques.
