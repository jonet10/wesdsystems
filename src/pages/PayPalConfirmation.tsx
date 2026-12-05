import { useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, Home, Loader2, RotateCcw, Wallet, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

type ConfirmationState = "success" | "failed" | "cancelled";

export default function PayPalConfirmationPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const state: ConfirmationState = useMemo(() => {
    const status = (searchParams.get("status") || "failed").toLowerCase();
    if (status === "success") return "success";
    if (status === "cancelled") return "cancelled";
    return "failed";
  }, [searchParams]);

  const orderId = searchParams.get("order_id") || "";
  const reference = searchParams.get("reference") || "";

  const content = {
    success: {
      title: "Paiement confirmé",
      message: "Votre paiement PayPal a été confirmé. Votre abonnement est maintenant actif.",
      icon: CheckCircle2,
      iconClass: "bg-emerald-400/15 border-emerald-400/30 text-emerald-400",
    },
    cancelled: {
      title: "Paiement annulé",
      message: "Vous avez annulé le paiement PayPal. Aucun montant n'a été débité.",
      icon: RotateCcw,
      iconClass: "bg-amber-400/15 border-amber-400/30 text-amber-400",
    },
    failed: {
      title: "Échec du paiement",
      message:
        "Le paiement PayPal n'a pas pu être confirmé. Si un montant a été débité, il vous sera remboursé automatiquement. Vous pouvez réessayer.",
      icon: XCircle,
      iconClass: "bg-red-400/15 border-red-400/30 text-red-400",
    },
  }[state];

  const Icon = content.icon;

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(34,197,94,0.18),_transparent_34%),linear-gradient(180deg,_#07111f_0%,_#0b1324_40%,_#111827_100%)] text-white flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-xl rounded-3xl border border-white/10 bg-white/6 backdrop-blur-xl shadow-2xl p-8 sm:p-10">
        <div className="flex items-center gap-3 mb-6">
          <div className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${content.iconClass}`}>
            <Icon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-white/60 flex items-center gap-1.5">
              <Wallet className="h-3.5 w-3.5" />
              PayPal
            </p>
            <h1 className="text-2xl font-semibold">{content.title}</h1>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-black/20 p-5 space-y-4">
          <div className="flex items-start gap-3">
            {state === "success" ? (
              <CheckCircle2 className="mt-0.5 h-6 w-6 text-emerald-400 shrink-0" />
            ) : state === "cancelled" ? (
              <Loader2 className="mt-0.5 h-6 w-6 text-amber-300 shrink-0" />
            ) : (
              <XCircle className="mt-0.5 h-6 w-6 text-red-400 shrink-0" />
            )}
            <div>
              <p className="text-base font-medium">{content.message}</p>
              {state === "success" && (
                <p className="text-sm text-white/70 mt-1">
                  Toutes les fonctionnalités de votre plan sont désormais disponibles.
                </p>
              )}
            </div>
          </div>

          {(orderId || reference) && (
            <div className="grid gap-3 sm:grid-cols-2 text-sm">
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <p className="text-white/50 text-xs uppercase tracking-wide">Commande</p>
                <p className="mt-1 font-medium break-all">{orderId || "Non fournie"}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/5 p-4">
                <p className="text-white/50 text-xs uppercase tracking-wide">Référence</p>
                <p className="mt-1 font-medium break-all">{reference || "Non fournie"}</p>
              </div>
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <Button asChild className="bg-emerald-500 text-white hover:bg-emerald-600">
            <Link to="/">
              <Home className="mr-2 h-4 w-4" />
              Retour au tableau de bord
            </Link>
          </Button>
          <Button
            variant="outline"
            className="border-white/15 bg-white/5 text-white hover:bg-white/10"
            onClick={() => navigate(-1)}
          >
            <RotateCcw className="mr-2 h-4 w-4" />
            Retour
          </Button>
        </div>
      </div>
    </div>
  );
}
