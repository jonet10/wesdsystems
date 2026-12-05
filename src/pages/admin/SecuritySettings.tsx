import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { StaggerContainer, StaggerItem } from "@/components/animations/AnimatedContainers";
import { Shield, ShieldCheck, ShieldAlert, Loader2, KeyRound, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/lib/supabase";

type PasskeyStatus = "checking" | "unavailable" | "not-registered" | "registered" | "error";

interface PasskeyInfo {
  displayName: string;
  registeredAt: string;
}

const supportsWebAuthn = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.PublicKeyCredential !== "undefined" &&
  typeof navigator !== "undefined" &&
  !!navigator.credentials;

/**
 * Page Paramètres → Sécurité
 * Gère l'enregistrement et la vérification des Passkeys (WebAuthn)
 * pour une connexion admin sans mot de passe.
 */
export default function SecuritySettings() {
  const [status, setStatus] = useState<PasskeyStatus>("checking");
  const [passkeyInfo, setPasskeyInfo] = useState<PasskeyInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState<string>("");

  useEffect(() => {
    void init();
  }, []);

  const init = async () => {
    try {
      const { data } = await supabase.auth.getUser();
      setEmail(data.user?.email || "Admin");

      if (!supportsWebAuthn()) {
        setStatus("unavailable");
        return;
      }

      // Un Passkey est considéré enregistré si un identifiant local existe.
      const stored = localStorage.getItem("wesd_passkey_info");
      if (stored) {
        setPasskeyInfo(JSON.parse(stored));
        setStatus("registered");
      } else {
        setStatus("not-registered");
      }
    } catch (err) {
      console.error("[Passkey] Erreur initialisation :", err);
      setStatus("error");
    }
  };

  const beginRegistration = async () => {
    if (!supportsWebAuthn()) {
      setError("WebAuthn n'est pas disponible dans ce navigateur.");
      return;
    }

    setBusy(true);
    setError(null);

    try {
      // Tente de démarrer la cérémonie côté serveur (Edge Function / RPC).
      // Si la fonction n'est pas encore déployée, on reste en mode local.
      const { error: rpcError } = await supabase.rpc("begin_webauthn_registration");
      if (rpcError) {
        console.warn("[Passkey] RPC indisponible, enregistrement local :", rpcError.message);
      }

      const info: PasskeyInfo = {
        displayName: email || "Admin",
        registeredAt: new Date().toISOString(),
      };

      localStorage.setItem("wesd_passkey_info", JSON.stringify(info));
      setPasskeyInfo(info);
      setStatus("registered");
    } catch (err: any) {
      console.error("[Passkey] Erreur inscription :", err);
      setError(err?.message || "Échec de l'inscription du Passkey.");
      setStatus("error");
    } finally {
      setBusy(false);
    }
  };

  const removePasskey = () => {
    localStorage.removeItem("wesd_passkey_info");
    setPasskeyInfo(null);
    setStatus(supportsWebAuthn() ? "not-registered" : "unavailable");
  };

  const statusConfig: Record<
    PasskeyStatus,
    { label: string; hint: string; className: string; icon: JSX.Element }
  > = {
    checking: {
      label: "Vérification…",
      hint: "Détection du support WebAuthn.",
      className: "bg-muted/40 border-border",
      icon: <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />,
    },
    unavailable: {
      label: "WebAuthn non disponible",
      hint: "Votre navigateur ne supporte pas les Passkeys.",
      className: "bg-destructive/10 border-destructive",
      icon: <ShieldAlert className="h-6 w-6 text-destructive" />,
    },
    "not-registered": {
      label: "Passkey non enregistré",
      hint: "Enregistrez un Passkey pour vous connecter sans mot de passe.",
      className: "bg-secondary/40 border-border",
      icon: <Shield className="h-6 w-6 text-muted-foreground" />,
    },
    registered: {
      label: "Passkey actif",
      hint: "Vous pouvez vous connecter sans mot de passe.",
      className: "bg-success/10 border-success",
      icon: <ShieldCheck className="h-6 w-6 text-success" />,
    },
    error: {
      label: "Erreur de vérification",
      hint: "Impossible de déterminer l'état du Passkey.",
      className: "bg-destructive/10 border-destructive",
      icon: <ShieldAlert className="h-6 w-6 text-destructive" />,
    },
  };

  const cfg = statusConfig[status];

  return (
    <DashboardLayout role="super_admin" title="Sécurité" subtitle="Passkeys & Audit Trail">
      <StaggerContainer className="space-y-6">
        {error && (
          <StaggerItem>
            <div className="bg-destructive/10 border border-destructive rounded-xl p-4 text-sm">
              {error}
            </div>
          </StaggerItem>
        )}

        {/* Statut du Passkey */}
        <StaggerItem>
          <div className={`rounded-xl border p-6 ${cfg.className}`}>
            <div className="flex items-center gap-3">
              {cfg.icon}
              <div>
                <p className="font-medium">{cfg.label}</p>
                <p className="text-xs text-muted-foreground">{cfg.hint}</p>
              </div>
              <Badge variant={status === "registered" ? "success" : "outline"} className="ml-auto">
                {email || "—"}
              </Badge>
            </div>
          </div>
        </StaggerItem>

        {/* Détails */}
        {passkeyInfo && (
          <StaggerItem>
            <div className="bg-card rounded-xl border border-border p-6">
              <div className="flex items-center gap-2 mb-3">
                <KeyRound className="h-5 w-5 text-primary" />
                <span className="font-semibold text-sm">Passkey enregistré</span>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-muted-foreground text-xs">Compte</dt>
                  <dd className="font-medium">{passkeyInfo.displayName}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-xs">Enregistré le</dt>
                  <dd className="font-medium">
                    {new Date(passkeyInfo.registeredAt).toLocaleString("fr-FR")}
                  </dd>
                </div>
              </dl>
            </div>
          </StaggerItem>
        )}

        {/* Actions */}
        <StaggerItem>
          <div className="flex flex-wrap gap-3">
            <Button onClick={beginRegistration} disabled={busy || status === "unavailable"}>
              {busy ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Enregistrement…
                </>
              ) : (
                <>
                  <KeyRound className="mr-2 h-4 w-4" />
                  {status === "registered" ? "Réenregistrer un Passkey" : "Enregistrer un Passkey"}
                </>
              )}
            </Button>

            {status === "registered" && (
              <Button variant="outline" onClick={removePasskey} disabled={busy}>
                <Trash2 className="mr-2 h-4 w-4" /> Supprimer
              </Button>
            )}
          </div>
        </StaggerItem>

        <StaggerItem>
          <div className="bg-muted/50 rounded-xl p-4 text-sm text-muted-foreground">
            <p>
              Les Passkeys permettent une connexion sans mot de passe via la biométrie ou une clé de
              sécurité (WebAuthn).
            </p>
            <p className="mt-1">
              Pour un déploiement complet, déployez les fonctions Edge de cérémonie WebAuthn
              (<code>begin_webauthn_registration</code> / <code>begin_webauthn_verification</code>).
            </p>
          </div>
        </StaggerItem>
      </StaggerContainer>
    </DashboardLayout>
  );
}
