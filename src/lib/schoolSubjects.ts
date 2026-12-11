/**
 * Ordre d'affichage des matières demandé pour le carnet de notes, le
 * palmarès groupé et les bulletins :
 *   Français → Créole → Sciences Sociales → Sciences Expérimentales → Mathématiques
 * Les autres matières sont ajoutées ensuite, par ordre alphabétique.
 *
 * Le classement est insensible aux accents, à la casse et à la ponctuation
 * ("Sc. Expérimentales", "Sciences Experimentales", "sc experimentales", ...).
 */

export const CANONICAL_SUBJECT_ORDER = [
  "Français",
  "Créole",
  "Sciences Sociales",
  "Sciences Expérimentales",
  "Mathématiques",
] as const;

export function normalizeSubjectName(name: string | null | undefined): string {
  return String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function matches(normalized: string, aliases: string[]): boolean {
  return aliases.some((alias) => {
    const a = normalizeSubjectName(alias);
    return normalized === a || normalized.startsWith(a + " ") || normalized.includes(" " + a);
  });
}

/** Retourne l'index de tri canonique (0 = Français, 4 = Mathématiques, 100 = autre). */
export function subjectOrderIndex(name: string | null | undefined): number {
  const n = normalizeSubjectName(name);
  if (!n) return 100;

  if (matches(n, ["francais", "français", "fransais"])) return 0;
  if (matches(n, ["creole", "créole", "kreyol"])) return 1;
  if (
    matches(n, [
      "sciences sociales",
      "science sociale",
      "sc sociales",
      "sc sociale",
      "sciences social",
      "histoire geographie",
      "histoire geo",
    ])
  ) {
    return 2;
  }
  if (
    matches(n, [
      "sciences experimentales",
      "science experimentale",
      "sc experimentales",
      "sc experimentale",
      "sciences experimentale",
      "biologie",
      "biologies",
      "physique",
      "chimie",
    ])
  ) {
    return 3;
  }
  if (matches(n, ["mathematiques", "mathematique", "maths", "math"])) return 4;

  return 100;
}

export function compareSubjectNames(a: string | null | undefined, b: string | null | undefined): number {
  const ia = subjectOrderIndex(a);
  const ib = subjectOrderIndex(b);
  if (ia !== ib) return ia - ib;
  return normalizeSubjectName(a).localeCompare(normalizeSubjectName(b));
}

/**
 * Trie une liste (matières, examens, lignes de bulletin) selon l'ordre
 * canonique. Le nom est extrait via `getName`.
 */
export function sortBySubjectOrder<T>(items: T[], getName: (item: T) => string | null | undefined): T[] {
  return [...items].sort((a, b) => compareSubjectNames(getName(a), getName(b)));
}

/** Mention haïtienne à partir d'une moyenne sur 10. */
export function getMention(moyenne: number | null | undefined): string {
  if (moyenne === null || moyenne === undefined || Number.isNaN(Number(moyenne))) return "-";
  const m = Number(moyenne);
  if (m >= 8.5) return "Très Bien";
  if (m >= 7.5) return "Bien";
  if (m >= 6.5) return "Assez Bien";
  if (m >= 5.0) return "Passable";
  return "Insuffisant";
}
