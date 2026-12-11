-- 20261211 — Nettoyage des évaluations en double créées par la Saisie Groupée.
--
-- Contexte : la grille « Saisie Groupée (Excel) » cherchait les évaluations par
-- `name` au lieu de `period_name`. Quand une évaluation de la période existait
-- déjà avec un nom du type « Etape 1 – Mathématiques », la grille n'en trouvait
-- aucune et « Générer » créait une seconde évaluation vide nommée « Etape 1 ».
-- Les notes restaient donc attachées à l'ancienne évaluation, invisible dans la
-- grille groupée.
--
-- Correctif applicatif : `BulkGradesGrid.tsx` filtre désormais sur
-- `period_name` et réutilise l'évaluation qui contient déjà des notes.
--
-- Cette migration supprime uniquement les doublons SANS AUCUNE NOTE, et
-- seulement lorsqu'une autre évaluation du même groupe
-- (classe + matière + année + période) contient des notes. Aucune note n'est
-- supprimée ni déplacée. Idempotent : peut être rejouée sans effet.

WITH ranked AS (
  SELECT
    e.id,
    count(g.id) AS grade_count,
    max(count(g.id)) OVER (
      PARTITION BY e.class_id, e.subject_id, e.academic_year_id, e.period_name
    ) AS max_grade_count
  FROM public.school_exams e
  LEFT JOIN public.school_grades g ON g.exam_id = e.id
  GROUP BY e.id
)
DELETE FROM public.school_exams
WHERE id IN (
  SELECT id
  FROM ranked
  WHERE grade_count = 0
    AND max_grade_count > 0
);
