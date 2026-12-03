import { supabase } from "@/lib/supabase";

export interface BarSettings {
  businessName: string;
  logoUrl: string;
  slogan: string;
  email: string;
  phone: string;
  whatsapp: string;
  address: string;
  taxNumber: string;
  website: string;
  receiptHeader: string;
  receiptFooter: string;
  receiptPolicy: string;
  showQrCode: boolean;
  showBarcode: boolean;
  defaultMomentPrice: number;
  defaultMomentDuration: number;
  extraHourPrice: number;
  checkoutNightTime: string;
}

export interface BarBusinessDay {
  day: string;
  dayIndex: number;
  isOpen: boolean;
  openTime: string;
  closeTime: string;
}

export const DEFAULT_BAR_BUSINESS_DAYS: BarBusinessDay[] = [
  { day: "Lundi", dayIndex: 1, isOpen: true, openTime: "09:00", closeTime: "19:00" },
  { day: "Mardi", dayIndex: 2, isOpen: true, openTime: "09:00", closeTime: "19:00" },
  { day: "Mercredi", dayIndex: 3, isOpen: true, openTime: "09:00", closeTime: "19:00" },
  { day: "Jeudi", dayIndex: 4, isOpen: true, openTime: "09:00", closeTime: "19:00" },
  { day: "Vendredi", dayIndex: 5, isOpen: true, openTime: "09:00", closeTime: "20:00" },
  { day: "Samedi", dayIndex: 6, isOpen: true, openTime: "09:00", closeTime: "20:00" },
  { day: "Dimanche", dayIndex: 0, isOpen: false, openTime: "09:00", closeTime: "18:00" },
];

export interface BarSettingsSnapshot {
  settings: BarSettings;
  hasAdminPin: boolean;
}

export const DEFAULT_BAR_SETTINGS: BarSettings = {
  businessName: "",
  logoUrl: "",
  slogan: "",
  email: "",
  phone: "",
  whatsapp: "",
  address: "",
  taxNumber: "",
  website: "",
  receiptHeader: "",
  receiptFooter: "Merci pour votre confiance.",
  receiptPolicy: "",
  showQrCode: true,
  showBarcode: false,
  defaultMomentPrice: 1500,
  defaultMomentDuration: 2,
  extraHourPrice: 500,
  checkoutNightTime: "11:00",
};

interface BusinessRow {
  name: string | null;
  logo_url: string | null;
  nif: string | null;
  receipt_footer_message: string | null;
  receipt_policy_message: string | null;
  show_qr_code: boolean | null;
  show_barcode: boolean | null;
  admin_pin_hash: string | null;
}

interface SalonProfileRow {
  id: string;
  slogan: string | null;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  address: string | null;
  tax_number: string | null;
  website: string | null;
  social_media_links: Record<string, unknown> | null;
}

interface SalonBusinessHourRow {
  id: string;
  day_of_week: number;
  is_open: boolean;
  open_time: string;
  close_time: string;
}

interface BarExtraSettings {
  receiptHeader?: string;
  defaultMomentPrice?: number;
  defaultMomentDuration?: number;
  extraHourPrice?: number;
  checkoutNightTime?: string;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const asPositiveNumber = (value: unknown, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

/**
 * Load the bar/restaurant settings from the shared business tables.
 * Establishment identity lives in `businesses`, contact details and the
 * hotel/receipt preferences live in `salon_business_profiles` (JSONB extras).
 */
export async function getBarSettings(businessId: string): Promise<BarSettingsSnapshot> {
  const [{ data: business, error: businessError }, { data: profile, error: profileError }] = await Promise.all([
    supabase
      .from("businesses")
      .select(
        "name, logo_url, nif, receipt_footer_message, receipt_policy_message, show_qr_code, show_barcode, admin_pin_hash"
      )
      .eq("id", businessId)
      .maybeSingle(),
    supabase
      .from("salon_business_profiles")
      .select("id, slogan, email, phone, whatsapp, address, tax_number, website, social_media_links")
      .eq("business_id", businessId)
      .maybeSingle(),
  ]);

  if (businessError) throw new Error(businessError.message);
  if (profileError) throw new Error(profileError.message);

  const businessRow = (business as BusinessRow | null) ?? null;
  const profileRow = (profile as SalonProfileRow | null) ?? null;
  const extras = asRecord(asRecord(profileRow?.social_media_links).bar_settings) as BarExtraSettings;

  const settings: BarSettings = {
    ...DEFAULT_BAR_SETTINGS,
    businessName: businessRow?.name ?? "",
    logoUrl: businessRow?.logo_url ?? "",
    receiptFooter: businessRow?.receipt_footer_message ?? DEFAULT_BAR_SETTINGS.receiptFooter,
    receiptPolicy: businessRow?.receipt_policy_message ?? DEFAULT_BAR_SETTINGS.receiptPolicy,
    showQrCode: businessRow?.show_qr_code ?? DEFAULT_BAR_SETTINGS.showQrCode,
    showBarcode: businessRow?.show_barcode ?? DEFAULT_BAR_SETTINGS.showBarcode,
    slogan: profileRow?.slogan ?? "",
    email: profileRow?.email ?? "",
    phone: profileRow?.phone ?? "",
    whatsapp: profileRow?.whatsapp ?? "",
    address: profileRow?.address ?? "",
    taxNumber: profileRow?.tax_number ?? businessRow?.nif ?? "",
    website: profileRow?.website ?? "",
    receiptHeader: typeof extras.receiptHeader === "string" ? extras.receiptHeader : "",
    defaultMomentPrice: asPositiveNumber(extras.defaultMomentPrice, DEFAULT_BAR_SETTINGS.defaultMomentPrice),
    defaultMomentDuration: asPositiveNumber(
      extras.defaultMomentDuration,
      DEFAULT_BAR_SETTINGS.defaultMomentDuration
    ),
    extraHourPrice: asPositiveNumber(extras.extraHourPrice, DEFAULT_BAR_SETTINGS.extraHourPrice),
    checkoutNightTime:
      typeof extras.checkoutNightTime === "string" && extras.checkoutNightTime
        ? extras.checkoutNightTime
        : DEFAULT_BAR_SETTINGS.checkoutNightTime,
  };

  return { settings, hasAdminPin: Boolean(businessRow?.admin_pin_hash) };
}

/**
 * Persist the bar/restaurant settings in the real business records.
 * `branchId` (the active branch) keeps `salon_branches` contact info in sync.
 */
export async function saveBarSettings(
  businessId: string,
  branchId: string | null,
  settings: BarSettings
): Promise<void> {
  const businessName = settings.businessName.trim();
  if (!businessName) {
    throw new Error("Le nom de l'établissement est obligatoire.");
  }

  const phone = settings.phone.trim();
  const address = settings.address.trim();

  const { error: businessError } = await supabase
    .from("businesses")
    .update({
      name: businessName,
      logo_url: settings.logoUrl.trim() || null,
      nif: settings.taxNumber.trim() || null,
      receipt_footer_message: settings.receiptFooter.trim() || null,
      receipt_policy_message: settings.receiptPolicy.trim() || null,
      show_qr_code: settings.showQrCode,
      show_barcode: settings.showBarcode,
    })
    .eq("id", businessId);

  if (businessError) throw new Error(businessError.message);

  const { data: existing, error: lookupError } = await supabase
    .from("salon_business_profiles")
    .select("id, social_media_links")
    .eq("business_id", businessId)
    .maybeSingle();

  if (lookupError) throw new Error(lookupError.message);

  const existingRow = (existing as Pick<SalonProfileRow, "id" | "social_media_links"> | null) ?? null;
  const existingLinks = asRecord(existingRow?.social_media_links);
  const socialMediaLinks = {
    ...existingLinks,
    bar_settings: {
      ...asRecord(existingLinks.bar_settings),
      receiptHeader: settings.receiptHeader.trim(),
      defaultMomentPrice: settings.defaultMomentPrice,
      defaultMomentDuration: settings.defaultMomentDuration,
      extraHourPrice: settings.extraHourPrice,
      checkoutNightTime: settings.checkoutNightTime,
    },
  };

  const profilePayload = {
    slogan: settings.slogan.trim() || null,
    email: settings.email.trim() || null,
    phone: phone || null,
    whatsapp: settings.whatsapp.trim() || null,
    address: address || null,
    tax_number: settings.taxNumber.trim() || null,
    website: settings.website.trim() || null,
    social_media_links: socialMediaLinks,
  };

  if (existingRow) {
    const { error } = await supabase
      .from("salon_business_profiles")
      .update(profilePayload)
      .eq("id", existingRow.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await supabase
      .from("salon_business_profiles")
      .insert({ business_id: businessId, ...profilePayload });
    if (error) throw new Error(error.message);
  }

  if (branchId && branchId !== businessId) {
    // `business_branches` is the source of truth (a DB trigger mirrors it into
    // `salon_branches`), but legacy branches may only exist in `salon_branches`.
    const [businessBranchResult, salonBranchResult] = await Promise.all([
      supabase
        .from("business_branches")
        .update({ phone: phone || null, address: address || null })
        .eq("id", branchId),
      supabase
        .from("salon_branches")
        .update({ phone: phone || null, address: address || null })
        .eq("id", branchId),
    ]);

    if (businessBranchResult.error) {
      console.warn(
        "[barSettings] Impossible de synchroniser business_branches:",
        businessBranchResult.error.message
      );
    }
    if (salonBranchResult.error) {
      console.warn(
        "[barSettings] Impossible de synchroniser salon_branches:",
        salonBranchResult.error.message
      );
    }
  }
}

/**
 * Set the master cash-register PIN (hashed server side by the RPC).
 */
export async function setBarAdminPin(businessId: string, pin: string): Promise<void> {
  const { data, error } = await supabase.rpc("set_business_admin_pin", {
    p_business_id: businessId,
    p_pin: pin,
  });

  if (error) throw new Error(error.message);

  const result = data as { success?: boolean; error?: string } | null;
  if (!result?.success) {
    throw new Error(result?.error || "Impossible de définir le code PIN.");
  }
}

/**
 * Opening hours are shared with the salon module (`salon_business_hours`) so
 * every business type keeps a single source of truth.
 */
export async function getBarBusinessHours(businessId: string): Promise<BarBusinessDay[]> {
  const { data, error } = await supabase
    .from("salon_business_hours")
    .select("id, day_of_week, is_open, open_time, close_time")
    .eq("business_id", businessId)
    .order("day_of_week");

  if (error) throw new Error(error.message);

  const rows = (data as SalonBusinessHourRow[] | null) ?? [];
  if (rows.length === 0) return DEFAULT_BAR_BUSINESS_DAYS;

  return DEFAULT_BAR_BUSINESS_DAYS.map((defaultDay) => {
    const row = rows.find((item) => item.day_of_week === defaultDay.dayIndex);
    if (!row) return defaultDay;
    return {
      ...defaultDay,
      isOpen: row.is_open,
      openTime: row.open_time.slice(0, 5),
      closeTime: row.close_time.slice(0, 5),
    };
  });
}

export async function saveBarBusinessHours(
  businessId: string,
  days: BarBusinessDay[]
): Promise<void> {
  const { data: existingRows, error: lookupError } = await supabase
    .from("salon_business_hours")
    .select("id, day_of_week")
    .eq("business_id", businessId);

  if (lookupError) throw new Error(lookupError.message);

  const existingByDay = new Map<number, string>();
  ((existingRows as Array<{ id: string; day_of_week: number }> | null) ?? []).forEach((row) => {
    existingByDay.set(row.day_of_week, row.id);
  });

  for (const day of days) {
    const payload = {
      business_id: businessId,
      day_of_week: day.dayIndex,
      is_open: day.isOpen,
      open_time: day.openTime,
      close_time: day.closeTime,
    };

    const existingId = existingByDay.get(day.dayIndex);
    const { error } = existingId
      ? await supabase.from("salon_business_hours").update(payload).eq("id", existingId)
      : await supabase.from("salon_business_hours").insert(payload);

    if (error) throw new Error(error.message);
  }
}
