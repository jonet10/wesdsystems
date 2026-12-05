import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { AlertCircle, Banknote, CalendarRange, CreditCard, Loader2, Sparkles, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useBusinessSubscription } from "@/hooks/useBusinessSubscription";
import { supabase } from "@/lib/supabase";
import { buildMonCashSubscriptionPaymentLink } from "@/lib/moncash";
import {
  formatUsdAmount,
  parsePayPalPlanPrices,
  parsePayPalSettings,
} from "@/lib/paypal";
import { useCurrency } from "@/contexts/CurrencyContext";
import { cn } from "@/lib/utils";

type AppConfigMap = Record<string, string>;

type PaymentMethod = "moncash" | "paypal" | "manual";

const DEFAULT_CONFIG: AppConfigMap = {
  support_whatsapp: "38073835",
  support_phone: "31966855",
  payment_account_moncash: "31966855",
  payment_account_natcash: "31966855",
  payment_account_name: "WesdSystems",
};

const DURATION_OPTIONS = Array.from({ length: 12 }, (_, index) => index + 1);

const PAYMENT_METHODS: Array<{ id: PaymentMethod; label: string; icon: typeof CreditCard }> = [
  { id: "moncash", label: "MonCash", icon: CreditCard },
  { id: "paypal", label: "PayPal", icon: Wallet },
  { id: "manual", label: "Manuel", icon: Banknote },
];

type BusinessMeta = {
  id: string;
  name: string | null;
  currency_code: string | null;
};

export function SubscriptionPaymentCard({ compact = false }: { compact?: boolean }) {
  const { profile } = useAuth();
  const { data } = useBusinessSubscription();
  const { formatCompact, format } = useCurrency();
  const [durationMonths, setDurationMonths] = useState("1");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("moncash");
  const [isManualPaymentOpen, setIsManualPaymentOpen] = useState(false);
  const [isPayPalLoading, setIsPayPalLoading] = useState(false);

  const businessId = profile?.business_id ?? null;
  // Every module owner (salon, bar, school, pharmacy, stationery, auto parts…)
  // settles the subscription from their own Settings page.
  const isBusinessOwner = Boolean(businessId);

  const { data: business } = useQuery({
    queryKey: ["subscription-payment-card-business", businessId],
    enabled: Boolean(businessId),
    queryFn: async () => {
      if (!businessId) return null;
      const { data } = await supabase
        .from("businesses")
        .select("id, name, currency_code")
        .eq("id", businessId)
        .maybeSingle();
      return (data as BusinessMeta | null) ?? null;
    },
  });

  const { data: appConfig } = useQuery({
    queryKey: ["app-config"],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_app_config");
      if (error) {
        console.warn("[SubscriptionPaymentCard] Failed to load app config, using defaults:", error);
        return DEFAULT_CONFIG;
      }
      return { ...DEFAULT_CONFIG, ...(data as AppConfigMap || {}) };
    },
  });

  const supportWhatsapp = appConfig?.support_whatsapp || DEFAULT_CONFIG.support_whatsapp;

  const plan = data?.plan;
  const subscription = data?.subscription;
  const duration = Number(durationMonths || 1);
  const effectiveBillingCycle = duration === 1 ? "monthly" : duration >= 12 ? "yearly" : "custom";
  const monthlyPrice = plan ? Number(plan.monthly_price || 0) : 0;
  const baseAmount = monthlyPrice * duration;

  // PayPal never accepts HTG, so it is billed with the USD price the super
  // admin defined for this plan (Paramètres → PayPal).
  const payPalSettings = useMemo(() => parsePayPalSettings(appConfig || {}), [appConfig]);
  const payPalPlanPrices = useMemo(() => parsePayPalPlanPrices(appConfig || {}), [appConfig]);
  const payPalMonthlyUsd = plan ? payPalPlanPrices[plan.id] : undefined;
  const payPalAmountUsd = payPalMonthlyUsd ? payPalMonthlyUsd * duration : 0;
  const isPayPalAvailable = payPalSettings.enabled && Boolean(payPalMonthlyUsd);

  const paymentUrl = useMemo(() => {
    if (!businessId || !plan?.id) return null;
    return buildMonCashSubscriptionPaymentLink({
      businessId,
      subscriptionId: subscription?.id || null,
      planId: plan.id,
      billingCycle: effectiveBillingCycle,
      durationMonths: duration,
      businessName: business?.name || undefined,
      planName: plan.name,
      amount: baseAmount,
      currencyCode: business?.currency_code || "HTG",
    });
  }, [baseAmount, business?.currency_code, business?.name, businessId, duration, effectiveBillingCycle, plan?.id, plan?.name, subscription?.id]);

  const handlePayPalPayment = async () => {
    if (!businessId || !plan?.id || isPayPalLoading) return;

    setIsPayPalLoading(true);
    try {
      const response = await fetch("/api/paypal/subscription/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          business_id: businessId,
          plan_id: plan.id,
          billing_cycle: effectiveBillingCycle,
          duration_months: duration,
          business_name: business?.name || "",
          plan_name: plan.name,
          subscription_id: subscription?.id || null,
        }),
      });

      const payload = await response.json().catch(() => ({} as any));
      const approveUrl = payload?.data?.approve_url as string | undefined;

      if (!response.ok || !approveUrl) {
        throw new Error(payload?.error || "Impossible de démarrer le paiement PayPal.");
      }

      window.location.assign(approveUrl);
    } catch (error: any) {
      console.error("[SubscriptionPaymentCard] PayPal checkout error:", error);
      toast.error(
        error?.message === "Failed to fetch"
          ? "Service de paiement injoignable. Vérifiez votre connexion puis réessayez."
          : error?.message || "Impossible de démarrer le paiement PayPal."
      );
      setIsPayPalLoading(false);
    }
  };

  if (!isBusinessOwner) return null;

  return (
    <Card className={cn("border-primary/20 bg-gradient-to-br from-primary/10 to-cyan-500/10", compact && "mb-4")}>
      <CardContent className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold">Paiement d'abonnement</p>
                <Badge variant="secondary" className="gap-1">
                  <CalendarRange className="h-3.5 w-3.5" />
                  1 à 12 mois
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                Choisissez votre moyen de paiement : MonCash, PayPal ou un règlement manuel.
              </p>
              <p className="text-xs text-muted-foreground">
                {plan ? (
                  <>
                    Plan actuel: <span className="font-medium text-foreground">{plan.name}</span>
                    {" · "}
                    {formatCompact(monthlyPrice)} / mois · total {formatCompact(baseAmount)} {business?.currency_code || "HTG"}
                  </>
                ) : (
                  "Aucun plan détecté pour cet établissement."
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="space-y-2">
              <label className="text-xs font-medium text-muted-foreground">Durée</label>
              <Select value={durationMonths} onValueChange={setDurationMonths}>
                <SelectTrigger className="w-[160px]">
                  <SelectValue placeholder="Durée" />
                </SelectTrigger>
                <SelectContent>
                  {DURATION_OPTIONS.map((month) => (
                    <SelectItem key={month} value={String(month)}>
                      {month} mois
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2 sm:items-end">
              <div className="space-y-2">
                <label className="text-xs font-medium text-muted-foreground">Moyen de paiement</label>
                <div className="flex flex-wrap gap-2">
                  {PAYMENT_METHODS.map((method) => {
                    const Icon = method.icon;
                    const isSelected = paymentMethod === method.id;
                    const isDisabled = method.id === "paypal" && !isPayPalAvailable;
                    return (
                      <button
                        key={method.id}
                        type="button"
                        onClick={() => setPaymentMethod(method.id)}
                        disabled={isDisabled}
                        title={
                          isDisabled
                            ? "PayPal n'est pas disponible pour ce plan"
                            : undefined
                        }
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
                          isSelected
                            ? "border-primary bg-primary/15 text-primary"
                            : "border-border bg-background text-muted-foreground hover:text-foreground",
                          isDisabled && "cursor-not-allowed opacity-50 hover:text-muted-foreground"
                        )}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {method.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row flex-wrap justify-end">
                <Button variant="outline" asChild>
                  <Link to="/#pricing">
                    Changer de plan
                  </Link>
                </Button>

                {paymentMethod === "moncash" && (
                  <Button asChild disabled={!paymentUrl || !plan}>
                    <Link to={paymentUrl || "#"}>
                      <CreditCard className="mr-2 h-4 w-4" />
                      Payer avec MonCash
                    </Link>
                  </Button>
                )}

                {paymentMethod === "paypal" && (
                  <Button
                    onClick={handlePayPalPayment}
                    disabled={!plan || !isPayPalAvailable || isPayPalLoading}
                    className="bg-[#003087] text-white hover:bg-[#00266b]"
                  >
                    {isPayPalLoading ? (
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                      <Wallet className="mr-2 h-4 w-4" />
                    )}
                    Payer {formatUsdAmount(payPalAmountUsd)} avec PayPal
                  </Button>
                )}

                {paymentMethod === "manual" && (
                  <Button
                    variant="secondary"
                    onClick={() => setIsManualPaymentOpen(true)}
                    disabled={!plan}
                  >
                    <Banknote className="mr-2 h-4 w-4" />
                    Paiement manuel
                  </Button>
                )}
              </div>

              <p className="text-[11px] text-muted-foreground text-right mt-1">
                {paymentMethod === "paypal" ? (
                  isPayPalAvailable ? (
                    <>
                      Montant PayPal : <span className="font-medium text-foreground">{formatUsdAmount(payPalAmountUsd)}</span>{" "}
                      (prix en USD défini par l'administrateur · {duration} mois).
                    </>
                  ) : payPalSettings.enabled ? (
                    "PayPal n'est pas encore disponible pour ce plan : l'administrateur doit définir son prix en USD."
                  ) : (
                    "PayPal est actuellement désactivé sur la plateforme."
                  )
                ) : (
                  "Le montant est calculé à partir du prix mensuel multiplié par la durée sélectionnée."
                )}
              </p>
            </div>
          </div>
        </div>

        {!plan && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 p-3 text-sm text-amber-100">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <p>Le plan n'est pas encore défini. Assure-toi d'avoir sélectionné un plan au moment de l'inscription ou demande au super admin de le corriger.</p>
          </div>
        )}
      </CardContent>

      <Dialog open={isManualPaymentOpen} onOpenChange={setIsManualPaymentOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Paiement Manuel</DialogTitle>
            <DialogDescription>
              Instructions pour régler votre abonnement en espèces, virement ou transfert.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="rounded-lg bg-muted p-4 space-y-2">
              <div className="flex justify-between items-center text-sm">
                <span className="text-muted-foreground">Plan choisi :</span>
                <span className="font-medium">{plan?.name}</span>
              </div>
              <div className="flex justify-between items-center text-sm">
                <span className="text-muted-foreground">Durée :</span>
                <span className="font-medium">{duration} mois</span>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-border/50">
                <span className="font-medium">Total à payer :</span>
                <span className="text-lg font-bold text-primary">{format(baseAmount)}</span>
              </div>
            </div>
            
            <div className="space-y-3 text-sm">
              <p>
                Pour activer ou prolonger votre compte pour la durée spécifiée, veuillez envoyer ce montant via :
              </p>
              <ul className="list-disc pl-5 space-y-1 text-muted-foreground">
                <li>MonCash (transfert direct)</li>
                <li>NatCash</li>
                <li>Virement bancaire</li>
                <li>Dépôt en espèces</li>
              </ul>
              
              <div className="mt-4 rounded-lg border border-primary/20 bg-primary/5 p-4 text-center">
                <p className="font-medium text-foreground mb-2">Contactez-nous sur WhatsApp pour le paiement :</p>
                <a 
                  href={`https://wa.me/${supportWhatsapp}?text=Bonjour, je souhaite payer manuellement ${format(baseAmount)} pour ${duration} mois d'abonnement au plan ${plan?.name} (Entreprise: ${business?.name}).`} 
                  target="_blank" 
                  rel="noreferrer"
                  className="inline-flex items-center justify-center rounded-md bg-[#25D366] px-4 py-2 text-sm font-medium text-white hover:bg-[#128C7E] transition-colors"
                >
                  +{supportWhatsapp}
                </a>
              </div>
              
              <p className="text-xs text-muted-foreground text-center mt-2">
                Une fois le reçu de paiement envoyé, un administrateur activera votre compte manuellement en quelques minutes.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsManualPaymentOpen(false)}>Fermer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
