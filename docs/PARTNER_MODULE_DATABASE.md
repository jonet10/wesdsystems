# MODÈLE DE DONNÉES — MODULE PARTENAIRE WESD SYSTEMS

Ce document décrit le schéma relationnel étendu tout en préservant à 100% les tables et données existantes.

---

## 1. TABLES EXISTANTES CONSERVÉES & ENRICHIES

1. **`public.partners`** (existante) :
   - Statuts supportés : `pending`, `approved`, `active`, `suspended`, `rejected`.
   - Enrichissement : `can_create_businesses` (BOOLEAN), `default_currency` (VARCHAR), `supported_roles` (TEXT[] ou via `partner_roles`).
2. **`public.partner_tiers`** (existante) : paliers Bronze, Silver, Gold, Platinum.
3. **`public.partner_wallets`** (existante) : `available_balance`, `pending_balance`, `lifetime_earnings`, `total_payouts`.
4. **`public.partner_commissions`** (existante) :
   - Enrichissement : `partner_role` (`referrer`, `reseller`, `manager`), `payment_id` (UUID), `payment_reference` (TEXT), `idempotency_key` (TEXT UNIQUE), `validated_at` (TIMESTAMPTZ), `validated_by` (UUID).
   - Statuts supportés : `pending`, `validated`, `available`, `paid`, `reversed`, `cancelled`.
5. **`public.partner_payout_requests`** (existante) : demandes de retrait.
6. **`public.partner_transactions`** (existante) : grand livre immuable des mouvements financiers.
7. **`public.partner_referrals`** & **`public.partner_application_audit_logs`** (existantes).
8. **`public.businesses`** (existante) :
   - Ajout de `created_by_partner_id` (UUID nullable), `owner_email` (TEXT), `owner_name` (TEXT), `currency_code` (VARCHAR(8)), `language_code` (VARCHAR(8)), `country_code` (TEXT), `address` (TEXT), `phone` (TEXT), `notes` (TEXT).

---

## 2. NOUVELLES TABLES RELATIONNELLES

### 2.1. `public.partner_roles`
Associe un partenaire à un ou plusieurs rôles actifs (`referrer`, `reseller`, `manager`), configurables par l'administrateur WESD.
- `id` UUID PK
- `partner_id` UUID FK -> `partners(id)` ON DELETE CASCADE
- `role_type` TEXT CHECK (`'referrer'`, `'reseller'`, `'manager'`)
- `is_enabled` BOOLEAN DEFAULT true
- `assigned_by` UUID FK -> `profiles(id)`
- `created_at`, `updated_at` TIMESTAMPTZ
- `UNIQUE (partner_id, role_type)`

### 2.2. `public.partner_commission_rules`
Règles de calcul configurables par l'administrateur WESD selon le rôle et l'événement.
- `id` UUID PK
- `role_type` TEXT CHECK (`'referrer'`, `'reseller'`, `'manager'`)
- `commission_mode` TEXT CHECK (`'percentage'`, `'fixed'`)
- `rate_value` NUMERIC(8,2)
- `fixed_amount` NUMERIC(14,2)
- `trigger_event` TEXT CHECK (`'initial_payment'`, `'renewal'`, `'upgrade'`, `'management_fee'`)
- `is_active` BOOLEAN DEFAULT true
- `created_at`, `updated_at` TIMESTAMPTZ

### 2.3. `public.partner_businesses`
Relation entre partenaires et entreprises clientes, séparant **relation commerciale**, **création** et **autorisation d'accès opérationnel**.
- `id` UUID PK
- `partner_id` UUID FK -> `partners(id)` ON DELETE CASCADE
- `business_id` UUID FK -> `businesses(id)` ON DELETE CASCADE
- `relationship_type` TEXT CHECK (`'referrer'`, `'reseller'`, `'manager'`, `'creator'`)
- `access_status` TEXT CHECK (`'none'`, `'pending_approval'`, `'authorized'`, `'revoked'`) DEFAULT `'none'`
- `access_scopes` JSONB DEFAULT `'{"view_overview":true,"view_subscriptions":true,"view_invoices":false,"assist_support":true}'::jsonb`
- `authorized_by` UUID FK -> `profiles(id)`
- `authorized_at` TIMESTAMPTZ
- `revoked_by` UUID FK -> `profiles(id)`
- `revoked_at` TIMESTAMPTZ
- `idempotency_key` TEXT
- `created_at`, `updated_at` TIMESTAMPTZ
- `UNIQUE (partner_id, business_id)`

### 2.4. `public.business_owner_invitations`
Invitations sécurisées envoyées aux propriétaires d'entreprises créées par un partenaire (aucun mot de passe connu ou partagé).
- `id` UUID PK
- `business_id` UUID FK -> `businesses(id)` ON DELETE CASCADE
- `invited_by_partner_id` UUID FK -> `partners(id)` ON DELETE SET NULL
- `owner_name` TEXT NOT NULL
- `owner_email` TEXT NOT NULL
- `token_hash` TEXT NOT NULL UNIQUE
- `status` TEXT CHECK (`'pending'`, `'accepted'`, `'expired'`, `'revoked'`) DEFAULT `'pending'`
- `expires_at` TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '7 days')
- `accepted_at` TIMESTAMPTZ
- `accepted_by` UUID FK -> `profiles(id)`
- `created_at` TIMESTAMPTZ NOT NULL DEFAULT now()

### 2.5. `public.partner_leads`
Suivi des prospects commerciaux du partenaire.
- `id` UUID PK
- `partner_id` UUID FK -> `partners(id)` ON DELETE CASCADE
- `company_name` TEXT NOT NULL
- `contact_name` TEXT NOT NULL
- `email` TEXT
- `phone` TEXT
- `business_type` TEXT
- `estimated_plan` TEXT
- `status` TEXT CHECK (`'new'`, `'contacted'`, `'qualified'`, `'converted'`, `'lost'`) DEFAULT `'new'`
- `converted_business_id` UUID FK -> `businesses(id)` ON DELETE SET NULL
- `notes` TEXT
- `created_at`, `updated_at` TIMESTAMPTZ

### 2.6. `public.partner_sales`
Registre des ventes et abonnements initiés ou suivis par le partenaire.
- `id` UUID PK
- `partner_id` UUID FK -> `partners(id)` ON DELETE CASCADE
- `business_id` UUID FK -> `businesses(id)` ON DELETE CASCADE
- `subscription_id` UUID FK -> `business_subscriptions(id)` ON DELETE SET NULL
- `plan_id` UUID FK -> `subscription_plans(id)` ON DELETE SET NULL
- `amount` NUMERIC(14,2) NOT NULL DEFAULT 0
- `currency_code` VARCHAR(8) NOT NULL DEFAULT 'HTG'
- `payment_method` TEXT
- `payment_status` TEXT CHECK (`'pending'`, `'paid'`, `'failed'`, `'refunded'`) DEFAULT `'pending'`
- `payment_reference` TEXT UNIQUE
- `paid_at` TIMESTAMPTZ
- `created_at`, `updated_at` TIMESTAMPTZ

### 2.7. `public.partner_support_tickets`
Demandes d'assistance gérées par le partenaire pour le compte de ses entreprises clientes.
- `id` UUID PK
- `partner_id` UUID FK -> `partners(id)` ON DELETE CASCADE
- `business_id` UUID FK -> `businesses(id)` ON DELETE CASCADE
- `subject` TEXT NOT NULL
- `description` TEXT NOT NULL
- `priority` TEXT CHECK (`'low'`, `'normal'`, `'high'`, `'urgent'`) DEFAULT `'normal'`
- `status` TEXT CHECK (`'open'`, `'in_progress'`, `'resolved'`, `'closed'`) DEFAULT `'open'`
- `created_by` UUID FK -> `profiles(id)`
- `created_at`, `updated_at` TIMESTAMPTZ

### 2.8. `public.partner_audit_logs`
Journal complet des actions sensibles (création d'entreprise, invitation, octroi/révocation d'accès, commission, retrait, suspension).
- `id` UUID PK
- `partner_id` UUID FK -> `partners(id)` ON DELETE CASCADE
- `business_id` UUID FK -> `businesses(id)` ON DELETE SET NULL
- `actor_user_id` UUID FK -> `profiles(id)` ON DELETE SET NULL
- `action` TEXT NOT NULL
- `entity_type` TEXT NOT NULL
- `entity_id` UUID
- `metadata` JSONB DEFAULT '{}'::jsonb
- `created_at` TIMESTAMPTZ NOT NULL DEFAULT now()
