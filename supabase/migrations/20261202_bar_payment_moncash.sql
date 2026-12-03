-- ============================================================================
-- BAR / RESTO — Moyen de paiement MonCash
-- ============================================================================
-- L'interface POS propose MonCash, mais l'enum bar_payment_method ne le
-- contenait pas : l'insertion dans bar_sales échouait avec
-- « invalid input value for enum bar_payment_method: "MONCASH" ».
-- ============================================================================

ALTER TYPE public.bar_payment_method ADD VALUE IF NOT EXISTS 'MONCASH';
