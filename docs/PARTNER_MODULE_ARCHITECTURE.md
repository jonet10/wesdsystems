# ARCHITECTURE CIBLE DU MODULE PARTENAIRE — WESD SYSTEMS

**Inspiration :** Shopify Partners adapté à l'architecture multi-tenant WESD Systems (React + Vite + Supabase + Vercel).

---

## 1. PRINCIPES DIRECTEURS

1. **Compte unique multi-casquettes :** Un partenaire approuvé (`status IN ('approved', 'active')`) peut cumuler 3 rôles configurables :
   - `referrer` (**Apporteur d'affaires**) : parrainage, liens, prospects, commissions d'acquisition.
   - `reseller` (**Revendeur**) : création d'entreprises clientes, vente de plans d'abonnement, suivi commercial.
   - `manager` (**Gestionnaire**) : accompagnement opérationnel des entreprises clientes sur autorisation explicite du propriétaire.
2. **Séparation stricte Propriété / Accès / Parrainage :**
   - Créer ou parrainer une entreprise ne donne **jamais** les droits de super administrateur de l'entreprise au partenaire.
   - Chaque entreprise créée possède son propre tenant indépendant (`businesses` + branche par défaut + abonnement initial) et son propriétaire identifié (`owner_email`, invitation sécurisée sans mot de passe partagé).
   - L'accès opérationnel du partenaire dépend d'une **autorisation explicite** (`access_status = 'authorized'`) accordée par le propriétaire et révocable immédiatement (`revoked`).
3. **Intégrité financière & Idempotence :**
   - Les commissions ne sont créditées que sur des **paiements effectivement encaissés**, jamais sur des essais gratuits ou de simples mises à jour de ligne.
   - Chaque commission est liée à une référence de transaction unique (`payment_reference` / `idempotency_key`), empêchant tout doublon.
   - Après validation, une commission est immuable ; toute annulation passe par une écriture compensatoire (`reversal`).
   - Les demandes de retrait passent par une RPC atomique qui vérifie le statut actif/approuvé du partenaire, vérifie `available_balance >= montant`, et déplace immédiatement le montant vers `pending_balance` jusqu'à validation ou rejet administratif.

---

## 2. ARCHITECTURE DES ROUTES FRONTEND

### 2.1. Portail Partenaire (`/partner/*` — `src/pages/partner/`)
Layout dédié `PartnerLayout.tsx` + contexte `PartnerDataContext.tsx` + service `src/modules/partner/services/partnerPortalService.ts` :

| Route | Page | Rôle fonctionnel |
| :--- | :--- | :--- |
| `/partner` | `Overview.tsx` | Vue d'ensemble KPI (entreprises, actives, en attente, suspendues, abonnements, revenus, commissions en attente/disponibles, retraits, graphique mensuel). |
| `/partner/businesses` (et `/partner/clients` alias) | `Businesses.tsx` | Portefeuille « Mes entreprises » : recherche, filtres statut/abonnement, date, propriétaire, paiement, fiche détaillée. |
| `/partner/businesses/new` | `CreateBusiness.tsx` | Création transactionnelle et idempotente d'une entreprise cliente + invitation sécurisée du propriétaire. |
| `/partner/businesses/:businessId` | `BusinessDetail.tsx` | Fiche entreprise : infos générales, abonnement, factures autorisées, paiements, statut d'autorisation, journal d'événements, assistance. |
| `/partner/leads` | `Leads.tsx` | Gestion des prospects (`partner_leads`), suivi du pipeline et conversion en entreprise. |
| `/partner/sales` | `Sales.tsx` | Ventes réalisées, liens de paiement, suivi des encaissements. |
| `/partner/subscriptions` | `Subscriptions.tsx` | Suivi des abonnements, renouvellements, paiements, demande de changement de plan. |
| `/partner/commissions` | `Commissions.tsx` | Commissions par rôle, statut (`pending`, `validated`, `available`, `paid`, `reversed`), historique. |
| `/partner/wallet` | `Wallet.tsx` | Portefeuille financier : soldes (total, en attente, disponible, retiré) et grand livre (`partner_transactions`). |
| `/partner/payouts` | `Payouts.tsx` | Demandes de retrait (MonCash, NatCash, virement bancaire, PayPal/Wise selon pays) et suivi. |
| `/partner/support` | `Support.tsx` | Demandes d'assistance liées aux entreprises clientes (`partner_support_tickets`). |
| `/partner/referrals` | `Referrals.tsx` | Code, lien de parrainage, QR Code, statistiques clics/inscriptions et ressources marketing. |
| `/partner/settings` | `Settings.tsx` | Profil partenaire, rôles actifs, coordonnées de retrait par défaut. |

### 2.2. Administration WESD (`/admin/partners/*`)
Extension de `src/pages/admin/partners/` :
- Attribution et gestion des rôles partenaire (`referrer`, `reseller`, `manager`).
- Configuration des règles de commission par rôle (`partner_commission_rules`).
- Contrôle des entreprises créées/gérées et autorisations d'accès.
- Validation atomique des retraits (`process_partner_payout_request`).
- Suspension instantanée bloquant toute nouvelle opération sans affecter les entreprises clientes existantes.

---

## 3. MULTILINGUE & DEVISES

- Toutes les interfaces utilisent `useTranslation()` (`react-i18next`) avec des clés dédiées sous `partner.*` dans :
  - `src/locales/fr.json` (Français)
  - `src/locales/ht.json` (Créole haïtien)
  - `src/locales/en.json` (Anglais)
  - `src/locales/es.json` (Espagnol)
- Les montants utilisent `useCurrency()` (`HTG`, `USD`, etc.).
