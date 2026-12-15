# SÉCURITÉ SUPABASE & CONTRÔLE D'ACCÈS — MODULE PARTENAIRE

## 1. PRINCIPES DE SÉCURITÉ

1. **Aucune confiance aveugle au frontend :**
   - `partner_id`, `role`, `tenant_id` (`business_id`) et les soldes ne sont jamais acceptés tels quels depuis le client.
   - Toute RPC `SECURITY DEFINER` déduit `auth.uid()`, vérifie `partners.user_id = auth.uid()` ou `is_super_admin()`.
2. **Zéro exposition de `service_role` :**
   - Le navigateur n'utilise que la clé `anon` + JWT utilisateur.
3. **Isolation stricte des tenants (`businesses`) :**
   - Un partenaire ne peut voir une entreprise dans son portefeuille que si elle est liée dans `partner_businesses` (ou `referred_by_partner_id`) **et** ne peut voir ses données opérationnelles/factures détaillées que si `access_status = 'authorized'`.
   - Le propriétaire d'entreprise (`profiles.business_id = business_id`) peut révoquer l'accès immédiatement via `revoke_partner_business_access()`.
4. **Blocage des partenaires suspendus :**
   - Les RPC de création d'entreprise, demande de retrait, ajout de prospect et ouverture de ticket vérifient que `partner.status IN ('approved', 'active')`.
   - Un partenaire `suspended` conserve l'accès en lecture à son historique passé mais ne peut initier aucune nouvelle opération commerciale ou financière.
5. **Sécurité financière & Anti-doublon :**
   - Les inserts/updates directs sur `partner_wallets`, `partner_transactions`, `partner_commissions` sont interdits aux utilisateurs non-`super_admin`.
   - Les demandes de retrait passent exclusivement par `request_partner_payout(p_amount, p_method, p_details, p_note)` qui verrouille le portefeuille (`FOR UPDATE`), vérifie le solde disponible et déplace le montant en `pending_balance`.
   - La validation administrative passe par `process_partner_payout_request(p_payout_id, p_status, p_note)` qui crédite/débite atomiquement le grand livre (`partner_transactions`).
   - Les commissions possèdent une contrainte `UNIQUE (idempotency_key)` et des écritures de correction uniquement par `reversal`.
6. **Invitations propriétaires sécurisées :**
   - La création d'entreprise génère un jeton aléatoire (`encode(gen_random_bytes(32), 'hex')`) dont seul le hash SHA-256 est stocké dans `business_owner_invitations.token_hash`.
   - Aucun mot de passe n'est généré ou communiqué au partenaire.
