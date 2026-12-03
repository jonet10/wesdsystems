import { useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { setPharmacyBusinessId } from "../services/productService";

export function usePharmacyBusinessId(): string {
  const { profile } = useAuth();

  // Only trust the authenticated profile's business. Falling back to a cached
  // ID here can target a previous tenant until the profile finishes loading,
  // which triggers "Accès non autorisé" errors on pharmacy RPCs.
  const resolvedId = profile?.business_id ?? "";

  useEffect(() => {
    if (!resolvedId) return;

    setPharmacyBusinessId(resolvedId);
    try {
      localStorage.setItem("pharmacy_business_id", resolvedId);
    } catch {
      // localStorage may be unavailable (private mode); the in-memory ID is enough.
    }
  }, [resolvedId]);

  return resolvedId;
}

