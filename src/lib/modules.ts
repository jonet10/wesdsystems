import { glowupStore } from "./store";

export type ModuleType =
  | "salon"
  | "pharmacie"
  | "restaurant"
  | "market"
  | "boutique"
  | "auto_parts"
  | "school"
  | "stationery"
  | "hardware"
  | "grocery";

/**
 * Single source of truth for module routes. Aliases are kept because legacy
 * data uses both `restaurant`/`bar` and `school`/`school_payments`.
 */
export const MODULE_ROUTES: Record<string, string> = {
  salon: "/salon",
  pharmacie: "/pharmacie",
  restaurant: "/bar",
  bar: "/bar",
  market: "/market",
  boutique: "/boutique",
  auto_parts: "/auto-parts",
  school: "/school",
  school_payments: "/school",
  stationery: "/stationery",
  hardware: "/hardware",
  grocery: "/grocery",
};

export const MODULE_LABELS: Record<string, string> = {
  salon: "Salon de beauté",
  pharmacie: "Pharmacie",
  restaurant: "Bar / Resto / Hôtel",
  market: "Supermarché",
  boutique: "Boutique",
  auto_parts: "Pièces auto",
  school: "École",
  stationery: "Papeterie",
  hardware: "Quincaillerie",
  grocery: "Provision alimentaire",
};

export const BUSINESS_MODULE_OPTIONS: Array<{ value: ModuleType; label: string }> = [
  { value: "restaurant", label: MODULE_LABELS.restaurant },
  { value: "salon", label: MODULE_LABELS.salon },
  { value: "pharmacie", label: MODULE_LABELS.pharmacie },
  { value: "auto_parts", label: MODULE_LABELS.auto_parts },
  { value: "stationery", label: MODULE_LABELS.stationery },
  { value: "market", label: MODULE_LABELS.market },
  { value: "boutique", label: MODULE_LABELS.boutique },
  { value: "school", label: MODULE_LABELS.school },
  { value: "hardware", label: MODULE_LABELS.hardware },
  { value: "grocery", label: MODULE_LABELS.grocery },
];

export function normalizeModuleType(value?: string | null): ModuleType | null {
  if (!value) return null;
  if (value === "bar") return "restaurant";
  if (value === "school_payments") return "school";
  return value in MODULE_LABELS ? (value as ModuleType) : null;
}

export function getModuleRoute(value?: string | null): string | null {
  const normalized = normalizeModuleType(value);
  return normalized ? MODULE_ROUTES[normalized] ?? null : null;
}

export function getModuleLabel(value?: string | null): string {
  const normalized = normalizeModuleType(value);
  return normalized ? MODULE_LABELS[normalized] : value || "Module";
}

/**
 * Applies the module carried by a branch to the active UI module.
 * Returns the route to navigate to when the module changed, otherwise null.
 */
export function applyBranchModule(
  branchType?: string | null,
  fallbackType?: string | null
): string | null {
  const target = normalizeModuleType(branchType) ?? normalizeModuleType(fallbackType);
  if (!target) return null;

  const current = normalizeModuleType(glowupStore.getActiveBusiness());
  if (current === target) return null;

  glowupStore.setActiveBusiness(target as any);
  return MODULE_ROUTES[target] ?? "/";
}
