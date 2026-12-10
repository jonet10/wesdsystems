import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Capacitor } from "@capacitor/core";

/**
 * Gestion du bouton retour matériel Android (et du bouton retour navigateur).
 *
 * Comportement :
 *  - une boîte de dialogue / un menu / une feuille est ouverte -> on la ferme ;
 *  - il y a un historique interne -> on revient à la page précédente ;
 *  - on est sur une page racine -> on réduit l'application (pas de fermeture brutale).
 *
 * Sur le web (navigateur), ce composant ne fait rien : le bouton retour du
 * navigateur fonctionne déjà nativement.
 */
const ROOT_PATHS = new Set([
  "/",
  "/dashboard",
  "/admin",
  "/salon",
  "/market",
  "/boutique",
  "/hardware",
  "/grocery",
  "/pharmacie",
  "/bar",
  "/auto-parts",
  "/pieces-auto",
  "/ecole",
  "/school",
  "/papeterie",
  "/employee",
  "/partner",
]);

function closeTopOverlay(): boolean {
  if (typeof document === "undefined") return false;
  const overlay = document.querySelector(
    [
      '[role="dialog"][data-state="open"]',
      '[role="alertdialog"][data-state="open"]',
      '[data-state="open"][role="menu"]',
      '[data-radix-popper-content-wrapper]',
      '[data-state="open"][data-slot="sheet-content"]',
    ].join(","),
  );
  if (!overlay) return false;
  document.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }),
  );
  return true;
}

export function AndroidBackButton() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let disposed = false;
    let removeListener: (() => void) | undefined;

    void (async () => {
      try {
        const { App } = await import("@capacitor/app");
        const handle = await App.addListener("backButton", ({ canGoBack }) => {
          if (closeTopOverlay()) return;

          const isRoot = ROOT_PATHS.has(location.pathname);
          if (!isRoot) {
            if (canGoBack) {
              window.history.back();
            } else {
              navigate(-1);
            }
            return;
          }

          // Page racine : on réduit l'app au lieu de la fermer.
          void App.minimizeApp().catch(() => {
            void App.exitApp();
          });
        });

        if (disposed) {
          void handle.remove();
        } else {
          removeListener = () => void handle.remove();
        }
      } catch (error) {
        console.warn("[AndroidBackButton] plugin @capacitor/app indisponible:", error);
      }
    })();

    return () => {
      disposed = true;
      removeListener?.();
    };
  }, [location.pathname, navigate]);

  return null;
}
