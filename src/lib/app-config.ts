import { supabase } from "@/lib/supabase";

/**
 * Reads the platform configuration from `app_config`.
 * Values are always stored as text; use the typed parsers below when needed.
 */
export async function loadAppConfig(keys?: string[]): Promise<Record<string, string>> {
  let query = supabase.from("app_config").select("key, value");
  if (keys && keys.length > 0) {
    query = query.in("key", keys);
  }

  const { data, error } = await query;
  if (error) throw error;

  return Object.fromEntries(
    ((data || []) as Array<{ key: string; value: string | null }>).map((row) => [
      row.key,
      row.value ?? "",
    ])
  );
}

/**
 * Persists one or more values through the `upsert_app_config` RPC.
 *
 * Supabase RPC calls resolve with `{ error }` instead of throwing, so every
 * result is checked and the first failure is surfaced to the caller.
 */
export async function saveAppConfig(
  entries: Record<string, string | number | boolean | null | undefined>
): Promise<void> {
  const payload = Object.entries(entries).filter(([, value]) => value !== undefined);
  if (payload.length === 0) return;

  const results = await Promise.all(
    payload.map(([key, value]) =>
      supabase.rpc("upsert_app_config", {
        p_key: key,
        p_value: value === null ? "" : String(value),
      })
    )
  );

  const failure = results.find((result) => result.error);
  if (failure?.error) throw failure.error;
}

/**
 * Stores a secret in the server-only `app_secrets` table.
 * Secrets are never read back into the browser.
 */
export async function setAppSecret(key: string, value: string): Promise<void> {
  const { error } = await supabase.rpc("set_app_secret", {
    p_key: key,
    p_value: value,
  });
  if (error) throw error;
}

export function parseBoolean(value: string | null | undefined, fallback = false): boolean {
  if (value == null || value === "") return fallback;
  return value === "true" || value === "1";
}

export function parseNumber(value: string | null | undefined, fallback = 0): number {
  if (value == null || value === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}
