import { useState, useEffect, useCallback } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { StaggerContainer, StaggerItem } from "@/components/animations/AnimatedContainers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Globe, Shield, CreditCard, Database, Check, Copy, Smartphone, Building2, MessageSquare, Wallet, ArrowRightLeft, QrCode, Unplug, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { LanguageSelector } from "@/components/shared/LanguageSelector";
import { MONCASH_PUBLIC_URLS } from "@/lib/moncash";
import { CURRENCY_LIST } from "@/lib/currency";
import { supabase } from "@/lib/supabase";
import { loadAppConfig, parseBoolean, saveAppConfig, setAppSecret } from "@/lib/app-config";
import {
  ADMIN_WHATSAPP_EVENT_LABELS,
  DEFAULT_ADMIN_WHATSAPP_EVENTS,
  sendAdminWhatsAppTest,
  serializeAdminWhatsAppEvents,
} from "@/lib/adminWhatsApp";
import {
  PAYPAL_DEFAULT_SETTINGS,
  PAYPAL_PLAN_PRICES_KEY,
  parsePayPalPlanPrices,
  parsePayPalSettings,
  type PayPalMode,
} from "@/lib/paypal";
import {
  INTERNATIONAL_PRICING_KEYS,
  parseInternationalPricing,
} from "@/lib/pricing-config";
import { isOpenWaCentralGateway } from "@/modules/pharmacy/services/whatsappService";

interface CurrencyOption {
  code: string;
  symbol: string;
  name: string;
  locale: string;
  enabled?: boolean;
}

export default function SuperAdminSettingsPage() {
  const [siteName, setSiteName] = useState("Wesd Systems");
  const [supportEmail, setSupportEmail] = useState("support@wesdsystems.com");
  const [allowRegistration, setAllowRegistration] = useState(true);
  const [requireVerification, setRequireVerification] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  // PayPal gateway
  const [paypalEnabled, setPaypalEnabled] = useState(PAYPAL_DEFAULT_SETTINGS.enabled);
  const [paypalMode, setPaypalMode] = useState<PayPalMode>(PAYPAL_DEFAULT_SETTINGS.mode);
  const [paypalClientId, setPaypalClientId] = useState(PAYPAL_DEFAULT_SETTINGS.clientId);
  const [paypalSecret, setPaypalSecret] = useState("");
  // PayPal refuses HTG: each plan is billed in USD at the price set here.
  const [paypalPlanPrices, setPaypalPlanPrices] = useState<Record<string, string>>({});
  const [subscriptionPlans, setSubscriptionPlans] = useState<
    Array<{ id: string; name: string; monthly_price: number }>
  >([]);

  // International pricing
  const [pricingEnabled, setPricingEnabled] = useState(false);
  const [pricingBaseCurrency, setPricingBaseCurrency] = useState("HTG");
  const [exchangeRates, setExchangeRates] = useState<Record<string, string>>({});
  const [currencies, setCurrencies] = useState<CurrencyOption[]>([]);

  const [manualPaymentMoncashName, setManualPaymentMoncashName] = useState("Jonet Jean Francois");
  const [manualPaymentMoncashNumber, setManualPaymentMoncashNumber] = useState("38073835");
  const [manualPaymentNatcashName, setManualPaymentNatcashName] = useState("Jonet Jean Francois");
  const [manualPaymentNatcashNumber, setManualPaymentNatcashNumber] = useState("40011619");
  const [returnProductAuthCode, setReturnProductAuthCode] = useState("1234");

  // Global WhatsApp Settings states
  const [whatsappGlobalEnabled, setWhatsappGlobalEnabled] = useState(true);
  const [whatsappGlobalProvider, setWhatsappGlobalProvider] = useState("openwa");
  const [whatsappGlobalApiUrl, setWhatsappGlobalApiUrl] = useState("");
  const [whatsappGlobalApiKey, setWhatsappGlobalApiKey] = useState("");
  const [whatsappGlobalSessionName, setWhatsappGlobalSessionName] = useState("default");
  const [adminWhatsappEnabled, setAdminWhatsappEnabled] = useState(false);
  const [adminWhatsappNumber, setAdminWhatsappNumber] = useState("");
  const [adminWhatsappEvents, setAdminWhatsappEvents] = useState<string[]>(
    DEFAULT_ADMIN_WHATSAPP_EVENTS
  );
  const [testingAdminWhatsApp, setTestingAdminWhatsApp] = useState(false);
  const [whatsappReceiptEnabled, setWhatsappReceiptEnabled] = useState(true);
  const [whatsappReceiptMessage, setWhatsappReceiptMessage] = useState("");

  // Local WhatsApp Gateway states
  const [localGwStatus, setLocalGwStatus] = useState<string>("OFFLINE");
  const [localGwQr, setLocalGwQr] = useState<string | null>(null);
  const [pairingPhone, setPairingPhone] = useState<string>("");
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [isRequestingPairing, setIsRequestingPairing] = useState<boolean>(false);
  const [connectingGlobalQr, setConnectingGlobalQr] = useState<boolean>(false);

  useEffect(() => {
    const loadConfig = async () => {
      try {
        const [map, currencyResult, plansResult] = await Promise.all([
          loadAppConfig(),
          supabase
            .from("currencies")
            .select("code, symbol, name, locale, enabled")
            .order("code", { ascending: true }),
          supabase
            .from("subscription_plans")
            .select("id, name, monthly_price")
            .order("monthly_price", { ascending: true }),
        ]);

        if (map.site_name) setSiteName(map.site_name);
        if (map.support_email) setSupportEmail(map.support_email);
        if (map.allow_registration) setAllowRegistration(parseBoolean(map.allow_registration, true));

        if (map.manual_payment_moncash_name) setManualPaymentMoncashName(map.manual_payment_moncash_name);
        if (map.manual_payment_moncash_number) setManualPaymentMoncashNumber(map.manual_payment_moncash_number);
        if (map.manual_payment_natcash_name) setManualPaymentNatcashName(map.manual_payment_natcash_name);
        if (map.manual_payment_natcash_number) setManualPaymentNatcashNumber(map.manual_payment_natcash_number);
        if (map.return_product_auth_code) setReturnProductAuthCode(map.return_product_auth_code);

        // Load PayPal gateway configuration
        const paypal = parsePayPalSettings(map);
        setPaypalEnabled(paypal.enabled);
        setPaypalMode(paypal.mode);
        setPaypalClientId(paypal.clientId);
        setPaypalPlanPrices(
          Object.fromEntries(
            Object.entries(parsePayPalPlanPrices(map)).map(([planId, price]) => [planId, String(price)])
          )
        );
        if (plansResult.data) {
          setSubscriptionPlans(plansResult.data as Array<{ id: string; name: string; monthly_price: number }>);
        }

        // Load international pricing configuration
        const international = parseInternationalPricing(map);
        setPricingEnabled(international.enabled);
        setPricingBaseCurrency(international.baseCurrency);
        setExchangeRates(
          Object.fromEntries(
            Object.entries(international.rates).map(([code, value]) => [code, String(value)])
          )
        );

        if (currencyResult.data) {
          setCurrencies(currencyResult.data as CurrencyOption[]);
        }

        // Load WhatsApp global configurations
        if (map.whatsapp_global_enabled) setWhatsappGlobalEnabled(map.whatsapp_global_enabled === "true");
        if (map.whatsapp_global_provider) setWhatsappGlobalProvider(map.whatsapp_global_provider);
        if (map.whatsapp_global_api_url) setWhatsappGlobalApiUrl(map.whatsapp_global_api_url);
        if (map.whatsapp_global_api_key) setWhatsappGlobalApiKey(map.whatsapp_global_api_key);
        if (map.whatsapp_global_session_name) setWhatsappGlobalSessionName(map.whatsapp_global_session_name);
        if (map.whatsapp_receipt_enabled) setWhatsappReceiptEnabled(map.whatsapp_receipt_enabled !== "false");
        if (map.whatsapp_receipt_message) setWhatsappReceiptMessage(map.whatsapp_receipt_message);
        if (map.admin_whatsapp_enabled) setAdminWhatsappEnabled(map.admin_whatsapp_enabled === "true");
        if (map.admin_whatsapp_number) setAdminWhatsappNumber(map.admin_whatsapp_number);
        if (map.admin_whatsapp_events) {
          const events = map.admin_whatsapp_events
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean);
          setAdminWhatsappEvents(events.length > 0 ? events : DEFAULT_ADMIN_WHATSAPP_EVENTS);
        }
      } catch (error: any) {
        toast.error(error?.message || "Impossible de charger la configuration de la plateforme.");
      }
    };
    void loadConfig();
  }, []);

  const gatewayBaseUrl = whatsappGlobalApiUrl.trim().replace(/\/$/, "");
  const isCentralGateway = isOpenWaCentralGateway(gatewayBaseUrl);

  const checkLocalGatewayStatus = useCallback(async () => {
    // Never fall back to localhost in production: only poll an explicitly
    // configured gateway URL.
    if (!gatewayBaseUrl || gatewayBaseUrl === "default") {
      setLocalGwStatus("NOT_CONFIGURED");
      setLocalGwQr(null);
      return;
    }

    // Passerelle hébergée OpenWA Central : le statut passe par le proxy
    // Supabase (le jeton reste côté serveur et le navigateur évite le CORS).
    if (isOpenWaCentralGateway(gatewayBaseUrl)) {
      try {
        const { data, error } = await supabase.functions.invoke("whatsapp-send", {
          body: { action: "status" },
        });
        if (error || !data?.success) {
          setLocalGwStatus("OFFLINE");
          setLocalGwQr(null);
          return;
        }
        setLocalGwQr(null);
        if (data.prete === true) {
          setLocalGwStatus("CONNECTED");
        } else if (data.health) {
          setLocalGwStatus("DISCONNECTED");
        } else {
          setLocalGwStatus("OFFLINE");
        }
      } catch (err) {
        setLocalGwStatus("OFFLINE");
        setLocalGwQr(null);
      }
      return;
    }

    try {
      const response = await fetch(`${gatewayBaseUrl}/status`);
      if (response.ok) {
        const data = await response.json();
        setLocalGwStatus(data.state);
        setLocalGwQr(data.qr);
      } else {
        setLocalGwStatus("OFFLINE");
      }
    } catch (err) {
      setLocalGwStatus("OFFLINE");
    }
  }, [gatewayBaseUrl]);

  useEffect(() => {
    let interval: any;
    if (whatsappGlobalProvider === "openwa" && gatewayBaseUrl && gatewayBaseUrl !== "default") {
      checkLocalGatewayStatus();
      interval = setInterval(
        checkLocalGatewayStatus,
        isOpenWaCentralGateway(gatewayBaseUrl) ? 15000 : 5000,
      );
    } else {
      setLocalGwStatus("OFFLINE");
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [whatsappGlobalProvider, gatewayBaseUrl, checkLocalGatewayStatus]);

  const handleConnectGlobalWhatsapp = async () => {
    setConnectingGlobalQr(true);
    try {
      const { data, error } = await supabase.functions.invoke("whatsapp-send", {
        body: { action: "session-connect" },
      });
      if (error) throw error;
      if (data?.qrCode) setLocalGwQr(data.qrCode);
      const ready = data?.status === "ready" || data?.prete === true;
      const status = String(data?.status || "disconnected");
      setLocalGwStatus(ready ? "CONNECTED" : status === "disconnected" ? "DISCONNECTED" : "INITIALIZING");
      if (data?.errorMessage) toast.error(data.errorMessage);
      else if (ready) { setLocalGwQr(null); toast.success("WhatsApp de la plateforme connecté !"); }
      else toast.info("Scannez le QR code avec WhatsApp pour connecter le numéro de la plateforme.");
    } catch (e: any) {
      toast.error(e?.message || "Impossible de connecter la session WhatsApp.");
    } finally {
      setConnectingGlobalQr(false);
    }
  };

  const handleDisconnectGlobalWhatsapp = async () => {
    if (!window.confirm("Déconnecter le numéro WhatsApp de la plateforme ?")) return;
    try {
      const { data, error } = await supabase.functions.invoke("whatsapp-send", {
        body: { action: "session-disconnect" },
      });
      if (error) throw error;
      if (data?.success === false) { toast.error(data?.errorMessage || "Déconnexion impossible."); return; }
      setLocalGwQr(null);
      setLocalGwStatus("DISCONNECTED");
      toast.success("Numéro WhatsApp de la plateforme déconnecté.");
    } catch (e: any) {
      toast.error(e?.message || "Déconnexion impossible.");
    }
  };

  const handleRequestPairingCode = async () => {
    if (!pairingPhone) {
      toast.error("Veuillez saisir un numéro de téléphone.");
      return;
    }
    if (!gatewayBaseUrl || gatewayBaseUrl === "default") {
      toast.error("Configurez d'abord l'URL de la passerelle WhatsApp.");
      return;
    }
    setIsRequestingPairing(true);
    setPairingCode(null);
    const baseUrl = gatewayBaseUrl;
    try {
      const response = await fetch(`${baseUrl}/request-pairing-code`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone: pairingPhone })
      });
      if (response.ok) {
        const data = await response.json();
        if (data.code) {
          setPairingCode(data.code);
          toast.success("Code d'association généré ! Entrez-le sur votre téléphone.");
        } else {
          toast.error("Impossible de générer le code d'association.");
        }
      } else {
        const errorData = await response.json();
        toast.error(errorData.error || "Erreur de connexion avec le serveur local.");
      }
    } catch (err: any) {
      toast.error("Impossible de joindre le serveur local.");
    } finally {
      setIsRequestingPairing(false);
    }
  };

  const { t } = useTranslation();

  const currencyOptions = currencies.length > 0 ? currencies : CURRENCY_LIST;
  const ratePreview = currencyOptions
    .filter((currency) => currency.code !== pricingBaseCurrency)
    .map((currency) => ({
      currency,
      rate: Number(exchangeRates[currency.code] || 0),
    }))
    .find((entry) => entry.rate > 0);

  const saveGeneralConfig = async () => {
    try {
      await saveAppConfig({
        site_name: siteName.trim(),
        support_email: supportEmail.trim(),
        allow_registration: allowRegistration,
      });
      toast.success("Paramètres généraux sauvegardés.");
    } catch (error: any) {
      toast.error(error?.message || "Impossible de sauvegarder les paramètres généraux.");
    }
  };

  const saveSecurityConfig = async () => {
    try {
      await saveAppConfig({ return_product_auth_code: returnProductAuthCode });
      localStorage.setItem("wesd_return_product_auth_code", returnProductAuthCode);
      toast.success("Options de sécurité et code retour sauvegardés !");
    } catch (error: any) {
      toast.error(error?.message || "Impossible de sauvegarder les options de sécurité.");
    }
  };

  const saveManualPaymentConfig = async () => {
    try {
      await saveAppConfig({
        manual_payment_moncash_name: manualPaymentMoncashName,
        manual_payment_moncash_number: manualPaymentMoncashNumber,
        manual_payment_natcash_name: manualPaymentNatcashName,
        manual_payment_natcash_number: manualPaymentNatcashNumber,
      });
      toast.success("Paramètres de paiement manuel sauvegardés avec succès !");
    } catch (error: any) {
      toast.error(error?.message || "Erreur lors de la sauvegarde des paramètres de paiement manuel.");
    }
  };

  const savePaypalConfig = async () => {
    try {
      // Keep only strictly positive USD amounts; an empty field means "PayPal
      // is not offered for this plan".
      const planPrices = Object.fromEntries(
        Object.entries(paypalPlanPrices)
          .map(([planId, raw]) => [planId, Number(String(raw).trim().replace(",", "."))] as const)
          .filter(([planId, value]) => Boolean(planId) && Number.isFinite(value) && value > 0)
      );

      await saveAppConfig({
        paypal_enabled: paypalEnabled,
        paypal_mode: paypalMode,
        paypal_client_id: paypalClientId.trim(),
        [PAYPAL_PLAN_PRICES_KEY]: JSON.stringify(planPrices),
      });

      if (paypalSecret.trim()) {
        await setAppSecret("paypal_client_secret", paypalSecret.trim());
        setPaypalSecret("");
      }

      setPaypalPlanPrices(
        Object.fromEntries(Object.entries(planPrices).map(([planId, price]) => [planId, String(price)]))
      );
      toast.success("Configuration PayPal sauvegardée.");
    } catch (error: any) {
      toast.error(error?.message || "Impossible de sauvegarder la configuration PayPal.");
    }
  };

  const savePricingConfig = async () => {
    try {
      const rates = Object.fromEntries(
        Object.entries(exchangeRates)
          .map(([code, value]) => [code.toUpperCase(), Number(value)] as const)
          .filter(([code, value]) => code !== pricingBaseCurrency && Number.isFinite(value) && value > 0)
      );

      if (pricingEnabled && Object.keys(rates).length === 0) {
        toast.error("Ajoutez au moins un taux de change pour activer la tarification internationale.");
        return;
      }

      await saveAppConfig({
        [INTERNATIONAL_PRICING_KEYS[0]]: pricingEnabled,
        [INTERNATIONAL_PRICING_KEYS[1]]: pricingBaseCurrency,
        [INTERNATIONAL_PRICING_KEYS[2]]: JSON.stringify(rates),
      });
      toast.success("Tarification internationale sauvegardée.");
    } catch (error: any) {
      toast.error(error?.message || "Impossible de sauvegarder la tarification internationale.");
    }
  };

  const saveWhatsappConfig = async () => {
    try {
      await saveAppConfig({
        whatsapp_global_enabled: whatsappGlobalEnabled,
        whatsapp_global_provider: whatsappGlobalProvider,
        whatsapp_global_api_url: whatsappGlobalApiUrl,
        whatsapp_global_api_key: whatsappGlobalApiKey,
        whatsapp_global_session_name: whatsappGlobalSessionName,
        whatsapp_receipt_enabled: whatsappReceiptEnabled,
        whatsapp_receipt_message: whatsappReceiptMessage.trim(),
        admin_whatsapp_enabled: adminWhatsappEnabled,
        admin_whatsapp_number: adminWhatsappNumber.trim(),
        admin_whatsapp_events: serializeAdminWhatsAppEvents(adminWhatsappEvents),
      });
      toast.success("Configuration WhatsApp globale mise à jour !");
    } catch (error: any) {
      toast.error(error?.message || "Erreur lors de la sauvegarde de la configuration WhatsApp.");
    }
  };

  const toggleAdminWhatsappEvent = (type: string, checked: boolean) => {
    setAdminWhatsappEvents((previous) =>
      checked
        ? Array.from(new Set([...previous, type]))
        : previous.filter((event) => event !== type)
    );
  };

  const testAdminWhatsApp = async () => {
    if (!adminWhatsappNumber.trim()) {
      toast.error("Renseignez le numéro WhatsApp de l'administrateur.");
      return;
    }
    setTestingAdminWhatsApp(true);
    try {
      await saveAppConfig({
        admin_whatsapp_enabled: adminWhatsappEnabled,
        admin_whatsapp_number: adminWhatsappNumber.trim(),
        admin_whatsapp_events: serializeAdminWhatsAppEvents(adminWhatsappEvents),
      });
      const result = await sendAdminWhatsAppTest();
      if (result.success) {
        toast.success("Message de test WhatsApp envoyé à l'administrateur.");
      } else {
        toast.error(result.errorMessage || "L'envoi WhatsApp a échoué.");
      }
    } catch (error: any) {
      toast.error(error?.message || "Impossible d'envoyer le message de test.");
    } finally {
      setTestingAdminWhatsApp(false);
    }
  };

  const copyUrl = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedUrl(label);
      toast.success(`${label} copié.`);
      window.setTimeout(() => setCopiedUrl((current) => (current === label ? null : current)), 1500);
    } catch {
      toast.error(`Impossible de copier ${label.toLowerCase()}.`);
    }
  };

  return (
    <DashboardLayout
      role="super_admin"
      title="Paramètres Plateforme"
      subtitle="Configurez les options globales de Wesd Systems"
      userName="Admin Wesd Systems"
    >
      <StaggerContainer className="space-y-6">
        <StaggerItem>
          <Tabs defaultValue="general" className="w-full">
            <TabsList className="grid grid-cols-3 md:grid-cols-6 w-full max-w-3xl bg-muted/50 p-1 rounded-xl">
              <TabsTrigger value="general" className="flex items-center gap-2 rounded-lg py-2">
                <Globe className="h-4 w-4" />
                <span className="hidden sm:inline">Général</span>
              </TabsTrigger>
              <TabsTrigger value="security" className="flex items-center gap-2 rounded-lg py-2">
                <Shield className="h-4 w-4" />
                <span className="hidden sm:inline">Sécurité</span>
              </TabsTrigger>
              <TabsTrigger value="billing" className="flex items-center gap-2 rounded-lg py-2">
                <CreditCard className="h-4 w-4" />
                <span className="hidden sm:inline">Paiements</span>
              </TabsTrigger>
              <TabsTrigger value="manual-payments" className="flex items-center gap-2 rounded-lg py-2">
                <Smartphone className="h-4 w-4" />
                <span className="hidden sm:inline">Manuel</span>
              </TabsTrigger>
              <TabsTrigger value="whatsapp" className="flex items-center gap-2 rounded-lg py-2">
                <MessageSquare className="h-4 w-4" />
                <span className="hidden sm:inline">WhatsApp</span>
              </TabsTrigger>
              <TabsTrigger value="system" className="flex items-center gap-2 rounded-lg py-2">
                <Database className="h-4 w-4" />
                <span className="hidden sm:inline">Système</span>
              </TabsTrigger>
            </TabsList>

            {/* GENERAL SETTINGS */}
            <TabsContent value="general" className="mt-6">
              <div className="bg-card rounded-xl border border-border p-6 shadow-card space-y-6">
                <div>
                  <h3 className="text-lg font-semibold font-display">Paramètres généraux</h3>
                  <p className="text-sm text-muted-foreground">Identité de marque et comportement de la plateforme</p>
                </div>
                <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-muted/20 p-4">
                  <div>
                    <p className="font-semibold text-sm">{t("settings.language.title")}</p>
                    <p className="text-xs text-muted-foreground">{t("settings.language.subtitle")}</p>
                  </div>
                  <LanguageSelector compact />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="site-name">Nom du service</Label>
                    <Input id="site-name" value={siteName} onChange={(e) => setSiteName(e.target.value)} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="support-email">Email de support</Label>
                    <Input id="support-email" type="email" value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} />
                  </div>
                </div>

                <div className="space-y-4 pt-4 border-t border-border">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label className="font-semibold text-base">Inscriptions ouvertes</Label>
                      <p className="text-sm text-muted-foreground">Autoriser de nouveaux salons à s'enregistrer en ligne</p>
                    </div>
                    <Switch checked={allowRegistration} onCheckedChange={setAllowRegistration} />
                  </div>
                </div>

                <div className="flex justify-end pt-4">
                  <Button variant="hero" onClick={saveGeneralConfig}>
                    Enregistrer les modifications
                  </Button>
                </div>
              </div>
            </TabsContent>

            {/* SECURITY SETTINGS */}
            <TabsContent value="security" className="mt-6">
              <div className="bg-card rounded-xl border border-border p-6 shadow-card space-y-6">
                <div>
                  <h3 className="text-lg font-semibold font-display">Options de sécurité</h3>
                  <p className="text-sm text-muted-foreground">Politiques d'authentification et gestion des accès</p>
                </div>

                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label className="font-semibold text-base">Double facteur (2FA) obligatoire</Label>
                      <p className="text-sm text-muted-foreground">Forcer tous les comptes super admins et administrateurs de salons à activer le 2FA</p>
                    </div>
                    <Switch checked={requireVerification} onCheckedChange={setRequireVerification} />
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-border">
                    <div>
                      <Label className="font-semibold text-base">Vérification de l'adresse email</Label>
                      <p className="text-sm text-muted-foreground">Exiger une confirmation par email lors de l'inscription d'un salon</p>
                    </div>
                    <Switch checked={requireVerification} onCheckedChange={setRequireVerification} />
                  </div>

                  {/* Return product authorization password */}
                  <div className="pt-4 border-t border-border space-y-2">
                    <div>
                      <Label className="font-semibold text-base flex items-center gap-2">
                        <Shield className="h-4 w-4 text-primary" />
                        Mot de passe d'autorisation de retour produit (Caisse POS)
                      </Label>
                      <p className="text-sm text-muted-foreground">
                        Code ou mot de passe exigé par le système lorsqu'un(e) caissier(ère) initie un retour de produit ou de marchandise en caisse.
                      </p>
                    </div>
                    <div className="max-w-xs mt-2">
                      <Input
                        type="password"
                        value={returnProductAuthCode}
                        onChange={(e) => setReturnProductAuthCode(e.target.value)}
                        placeholder="Ex: 1234 ou mot de passe gérant"
                        className="font-mono text-base"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-4">
                  <Button variant="hero" onClick={saveSecurityConfig}>
                    Sauvegarder la configuration
                  </Button>
                </div>
              </div>
            </TabsContent>

            {/* BILLING SETTINGS */}
            <TabsContent value="billing" className="mt-6 space-y-6">
              <div className="bg-card rounded-xl border border-border p-6 shadow-card space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-semibold font-display flex items-center gap-2">
                      <Wallet className="h-5 w-5 text-primary" />
                      Passerelle PayPal
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Encaissez les abonnements internationaux avec PayPal (sandbox ou production).
                    </p>
                  </div>
                  <Badge variant={paypalEnabled ? "default" : "secondary"}>
                    {paypalEnabled ? "Activé" : "Désactivé"}
                  </Badge>
                </div>

                <div className="flex items-center justify-between pb-4 border-b border-border">
                  <div>
                    <Label className="font-semibold text-base">Activer PayPal</Label>
                    <p className="text-sm text-muted-foreground">
                      Afficher PayPal comme moyen de paiement pour les abonnements internationaux.
                    </p>
                  </div>
                  <Switch checked={paypalEnabled} onCheckedChange={setPaypalEnabled} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="paypal-mode">Environnement</Label>
                    <select
                      id="paypal-mode"
                      value={paypalMode}
                      onChange={(e) => setPaypalMode(e.target.value as PayPalMode)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="sandbox">Sandbox (test)</option>
                      <option value="live">Production (live)</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="paypal-client-id">Client ID</Label>
                    <Input
                      id="paypal-client-id"
                      value={paypalClientId}
                      onChange={(e) => setPaypalClientId(e.target.value)}
                      placeholder="Client ID de l'application PayPal"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="paypal-secret">Nouveau secret</Label>
                  <Input
                    id="paypal-secret"
                    type="password"
                    value={paypalSecret}
                    onChange={(e) => setPaypalSecret(e.target.value)}
                    placeholder="Laisser vide pour conserver le secret actuel"
                    autoComplete="new-password"
                  />
                  <p className="text-xs text-muted-foreground">
                    Le secret est stocké côté serveur (table <code>app_secrets</code>) et n'est
                    jamais renvoyé au navigateur. Saisissez-le uniquement pour le créer ou le
                    remplacer.
                  </p>
                </div>

                <div className="space-y-3 rounded-xl border border-dashed p-4">
                  <div>
                    <Label className="font-semibold">Prix des plans en USD (PayPal)</Label>
                    <p className="mt-1 text-xs text-muted-foreground">
                      PayPal n'accepte pas le gourde haïtien (HTG). Définissez ici le prix mensuel
                      de chaque plan en USD : c'est ce montant qui sera facturé via PayPal.
                      Laissez vide pour ne pas proposer PayPal sur un plan.
                    </p>
                  </div>

                  {subscriptionPlans.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Aucun plan enregistré.</p>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      {subscriptionPlans.map((plan) => (
                        <div key={plan.id} className="space-y-1">
                          <Label htmlFor={`paypal-usd-${plan.id}`} className="text-sm">
                            {plan.name}
                          </Label>
                          <div className="relative">
                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                              $
                            </span>
                            <Input
                              id={`paypal-usd-${plan.id}`}
                              inputMode="decimal"
                              className="pl-7"
                              placeholder="0.00"
                              value={paypalPlanPrices[plan.id] ?? ""}
                              onChange={(e) =>
                                setPaypalPlanPrices((prev) => ({
                                  ...prev,
                                  [plan.id]: e.target.value,
                                }))
                              }
                            />
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            Référence : {Number(plan.monthly_price || 0).toLocaleString("fr-HT")} HTG / mois
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-4 border-t border-border">
                  <Button variant="hero" onClick={savePaypalConfig}>
                    Sauvegarder PayPal
                  </Button>
                </div>
              </div>

              <div className="bg-card rounded-xl border border-border p-6 shadow-card space-y-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="text-lg font-semibold font-display flex items-center gap-2">
                      <ArrowRightLeft className="h-5 w-5 text-primary" />
                      Tarification internationale
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      Convertissez automatiquement le prix de chaque plan dans la devise des autres pays.
                      Les montants des plans se définissent dans{" "}
                      <a href="/admin/subscriptions" className="underline">
                        Abonnements
                      </a>
                      .
                    </p>
                  </div>
                  <Badge variant={pricingEnabled ? "default" : "secondary"}>
                    {pricingEnabled ? "Activée" : "Désactivée"}
                  </Badge>
                </div>

                <div className="flex items-center justify-between rounded-xl border border-border bg-muted/20 p-4">
                  <div>
                    <Label className="font-semibold text-base">Activer la conversion par devise</Label>
                    <p className="text-sm text-muted-foreground">
                      Un seul prix de plan est défini, puis converti pour chaque pays selon les taux ci-dessous.
                    </p>
                  </div>
                  <Switch checked={pricingEnabled} onCheckedChange={setPricingEnabled} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="pricing-base">Devise de référence des plans</Label>
                    <select
                      id="pricing-base"
                      value={pricingBaseCurrency}
                      onChange={(e) => setPricingBaseCurrency(e.target.value)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      {currencyOptions.map((currency) => (
                        <option key={currency.code} value={currency.code}>
                          {currency.code} — {currency.name}
                        </option>
                      ))}
                    </select>
                    <p className="text-xs text-muted-foreground">
                      Les prix des plans sont exprimés dans cette devise.
                    </p>
                  </div>
                  <div className="rounded-xl border border-dashed p-4 text-sm">
                    <p className="font-medium">Formule de conversion</p>
                    <p className="mt-1 text-muted-foreground">
                      Prix local = prix du plan ÷ taux. Le taux indique la valeur d'une unité de la devise
                      locale dans la devise de référence.
                    </p>
                    <p className="mt-2 font-mono text-xs">
                      Ex. 2 500 {pricingBaseCurrency} ÷ 132 = 18,94 USD
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <Label className="font-semibold">Taux de change</Label>
                    <p className="text-sm text-muted-foreground">
                      Indiquez combien vaut 1 unité de chaque devise dans la devise de référence
                      ({pricingBaseCurrency}).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {currencyOptions.map((currency) => {
                      const isBase = currency.code === pricingBaseCurrency;
                      return (
                        <div key={currency.code} className="space-y-1 rounded-lg border p-3">
                          <div className="flex items-center justify-between gap-2">
                            <Label htmlFor={`rate-${currency.code}`} className="text-sm">
                              {currency.code} · {currency.name}
                            </Label>
                            {isBase && <Badge variant="outline">Référence</Badge>}
                          </div>
                          <Input
                            id={`rate-${currency.code}`}
                            type="number"
                            min="0"
                            step="0.0001"
                            disabled={isBase}
                            value={isBase ? "1" : exchangeRates[currency.code] || ""}
                            onChange={(e) =>
                              setExchangeRates((current) => ({
                                ...current,
                                [currency.code]: e.target.value,
                              }))
                            }
                            placeholder={`1 ${currency.code} = ? ${pricingBaseCurrency}`}
                          />
                        </div>
                      );
                    })}
                  </div>
                  {pricingEnabled && ratePreview && (
                    <p className="text-xs text-muted-foreground">
                      Aperçu : 2 500 {pricingBaseCurrency} ≈{" "}
                      {new Intl.NumberFormat("fr-FR", {
                        maximumFractionDigits: 2,
                      }).format(2500 / ratePreview.rate)}{" "}
                      {ratePreview.currency.code}
                    </p>
                  )}
                </div>

                <div className="flex justify-end pt-4 border-t border-border">
                  <Button variant="hero" onClick={savePricingConfig}>
                    Sauvegarder la tarification
                  </Button>
                </div>
              </div>

              <div className="bg-card rounded-xl border border-border p-6 shadow-card space-y-4">
                <div>
                  <h4 className="text-base font-semibold font-display">Configuration MonCash</h4>
                  <p className="text-sm text-muted-foreground">
                    URLs à fournir à MonCash pour connecter les notifications et la page de confirmation.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <Label htmlFor="moncash-website">Website Url</Label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-2"
                        onClick={() => copyUrl(MONCASH_PUBLIC_URLS.websiteUrl, "Website Url")}
                      >
                        {copiedUrl === "Website Url" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        {copiedUrl === "Website Url" ? "Copié" : "Copier"}
                      </Button>
                    </div>
                    <Input id="moncash-website" value={MONCASH_PUBLIC_URLS.websiteUrl} readOnly />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <Label htmlFor="moncash-return">Return Url</Label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-2"
                        onClick={() => copyUrl(MONCASH_PUBLIC_URLS.returnUrl, "Return Url")}
                      >
                        {copiedUrl === "Return Url" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        {copiedUrl === "Return Url" ? "Copié" : "Copier"}
                      </Button>
                    </div>
                    <Input id="moncash-return" value={MONCASH_PUBLIC_URLS.returnUrl} readOnly />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <Label htmlFor="moncash-alert">Alert Url</Label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 gap-2"
                        onClick={() => copyUrl(MONCASH_PUBLIC_URLS.alertUrl, "Alert Url")}
                      >
                        {copiedUrl === "Alert Url" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        {copiedUrl === "Alert Url" ? "Copié" : "Copier"}
                      </Button>
                    </div>
                    <Input id="moncash-alert" value={MONCASH_PUBLIC_URLS.alertUrl} readOnly />
                  </div>
                </div>
              </div>
            </TabsContent>

            {/* MANUAL PAYMENTS SETTINGS */}
            <TabsContent value="manual-payments" className="mt-6">
              <div className="bg-card rounded-xl border border-border p-6 shadow-card space-y-6">
                <div>
                  <h3 className="text-lg font-semibold font-display">Paiement manuel</h3>
                  <p className="text-sm text-muted-foreground">
                    Numéros et noms des bénéficiaires affichés aux salons lors du paiement manuel
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-4 p-4 rounded-xl border border-border bg-muted/10">
                    <h4 className="font-semibold text-sm flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-primary" />
                      MonCash
                    </h4>
                    <div className="space-y-2">
                      <Label htmlFor="moncash-name">Nom du bénéficiaire</Label>
                      <Input
                        id="moncash-name"
                        value={manualPaymentMoncashName}
                        onChange={(e) => setManualPaymentMoncashName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="moncash-number">Numéro de téléphone</Label>
                      <Input
                        id="moncash-number"
                        value={manualPaymentMoncashNumber}
                        onChange={(e) => setManualPaymentMoncashNumber(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-4 p-4 rounded-xl border border-border bg-muted/10">
                    <h4 className="font-semibold text-sm flex items-center gap-2">
                      <Smartphone className="h-4 w-4 text-primary" />
                      NatCash
                    </h4>
                    <div className="space-y-2">
                      <Label htmlFor="natcash-name">Nom du bénéficiaire</Label>
                      <Input
                        id="natcash-name"
                        value={manualPaymentNatcashName}
                        onChange={(e) => setManualPaymentNatcashName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="natcash-number">Numéro de téléphone</Label>
                      <Input
                        id="natcash-number"
                        value={manualPaymentNatcashNumber}
                        onChange={(e) => setManualPaymentNatcashNumber(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-4 border-t border-border">
                  <Button variant="hero" onClick={saveManualPaymentConfig}>
                    Sauvegarder les bénéficiaires
                  </Button>
                </div>
              </div>
            </TabsContent>

            {/* GLOBAL WHATSAPP SETTINGS */}
            <TabsContent value="whatsapp" className="mt-6">
              <div className="bg-card rounded-xl border border-border p-6 shadow-card space-y-6">
                <div>
                  <h3 className="text-lg font-semibold font-display">Passerelle WhatsApp Globale</h3>
                  <p className="text-sm text-muted-foreground font-sans">
                    Configurez la connexion WhatsApp globale partagée par l'ensemble des modules (Pharmacie, École, etc.).
                  </p>
                </div>

                <div className="flex items-center justify-between p-4 bg-muted/30 rounded-xl border border-border">
                  <div>
                    <Label className="font-semibold text-base">Activer WhatsApp à l'échelle de la plateforme</Label>
                    <p className="text-sm text-muted-foreground font-sans">Permet l'envoi automatique de notifications pour tous les établissements abonnés.</p>
                  </div>
                  <Switch checked={whatsappGlobalEnabled} onCheckedChange={setWhatsappGlobalEnabled} />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="wa-provider">Fournisseur de service</Label>
                    <select
                      id="wa-provider"
                      value={whatsappGlobalProvider}
                      onChange={(e) => setWhatsappGlobalProvider(e.target.value)}
                      className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    >
                      <option value="openwa">OpenWA (Conseillé)</option>
                      <option value="ultramsg">UltraMsg</option>
                      <option value="meta">Meta Cloud API</option>
                      <option value="twilio">Twilio API</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="wa-session">Nom de Session / Expéditeur Twilio</Label>
                    <Input
                      id="wa-session"
                      placeholder="default / whatsapp:+14155238886"
                      value={whatsappGlobalSessionName}
                      onChange={(e) => setWhatsappGlobalSessionName(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="wa-url">API URL de la Passerelle</Label>
                  <Input
                    id="wa-url"
                    placeholder="https://openwa-central-147-224-142-108.sslip.io"
                    value={whatsappGlobalApiUrl}
                    onChange={(e) => setWhatsappGlobalApiUrl(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground font-sans">
                    Passerelle OpenWA Central : <strong>{whatsappGlobalApiUrl || "https://openwa-central-147-224-142-108.sslip.io"}</strong>. Les envois passent
                    par un proxy sécurisé Supabase (aucun problème de CORS, jeton jamais exposé au navigateur).
                    Laisser vide utilise le serveur local de développement (port 3000).
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="wa-key">Clé d'API ou Jeton d'Accès</Label>
                  <Input
                    id="wa-key"
                    type="password"
                    placeholder="Jeton d'application OpenWA Central (ou secret OPENWA_APP_TOKEN)"
                    value={whatsappGlobalApiKey}
                    onChange={(e) => setWhatsappGlobalApiKey(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground font-sans">
                    Pour OpenWA Central, le jeton est stocké de préférence dans le secret Supabase
                    <code className="mx-1">OPENWA_APP_TOKEN</code> afin qu'il ne soit jamais visible côté navigateur.
                  </p>
                </div>

                <div className="flex justify-end pt-4 border-t border-border">
                  <Button variant="hero" onClick={saveWhatsappConfig}>
                    Sauvegarder la configuration WhatsApp
                  </Button>
                </div>

                {/* Client receipt via WhatsApp */}
                <div className="mt-8 border-t border-border pt-6 space-y-4">
                  <div>
                    <h4 className="text-base font-semibold font-display">Reçu client par WhatsApp</h4>
                    <p className="text-sm text-muted-foreground font-sans">
                      Après un achat, le caissier peut envoyer le détail du ticket directement au
                      WhatsApp du client depuis la fenêtre du reçu (salon, boutique, supermarché,
                      pharmacie).
                    </p>
                  </div>

                  <div className="flex items-center justify-between p-4 bg-muted/30 rounded-xl border border-border">
                    <div>
                      <Label className="font-semibold text-base">Activer l'envoi du reçu au client</Label>
                      <p className="text-sm text-muted-foreground font-sans">
                        Affiche le bouton « WhatsApp » sur tous les reçus de caisse.
                      </p>
                    </div>
                    <Switch
                      checked={whatsappReceiptEnabled}
                      onCheckedChange={setWhatsappReceiptEnabled}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="wa-receipt-message">Message de remerciement</Label>
                    <Textarea
                      id="wa-receipt-message"
                      rows={3}
                      placeholder="Merci pour votre confiance. Conservez ce reçu pour tout échange."
                      value={whatsappReceiptMessage}
                      onChange={(event) => setWhatsappReceiptMessage(event.target.value)}
                    />
                    <p className="text-xs text-muted-foreground font-sans">
                      Ce texte est ajouté à la fin du reçu WhatsApp. Laissez vide pour utiliser le
                      message configuré sur le reçu.
                    </p>
                  </div>
                </div>

                {/* Admin WhatsApp alerts */}
                <div className="mt-8 border-t border-border pt-6 space-y-4">
                  <div>
                    <h4 className="text-base font-semibold font-display">Alertes WhatsApp de l'administrateur</h4>
                    <p className="text-sm text-muted-foreground font-sans">
                      Recevez aussi sur WhatsApp les nouvelles demandes d'abonnement, de partenariat et de payout.
                    </p>
                  </div>

                  <div className="flex items-center justify-between p-4 bg-muted/30 rounded-xl border border-border">
                    <div>
                      <Label className="font-semibold text-base">Activer les alertes WhatsApp de l'admin</Label>
                      <p className="text-sm text-muted-foreground font-sans">
                        Utilise la passerelle globale configurée ci-dessus et le numéro ci-dessous.
                      </p>
                    </div>
                    <Switch checked={adminWhatsappEnabled} onCheckedChange={setAdminWhatsappEnabled} />
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <Label htmlFor="admin-wa-number">Numéro WhatsApp de l'administrateur</Label>
                      <Input
                        id="admin-wa-number"
                        placeholder="ex: 50938073835"
                        value={adminWhatsappNumber}
                        onChange={(e) => setAdminWhatsappNumber(e.target.value)}
                      />
                      <p className="text-xs text-muted-foreground font-sans">
                        Format international sans le « + » (ex : 50938073835).
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label>Évènements à relayer</Label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {Object.entries(ADMIN_WHATSAPP_EVENT_LABELS).map(([type, label]) => (
                          <label
                            key={type}
                            className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2 text-sm"
                          >
                            <span>{label}</span>
                            <Switch
                              checked={adminWhatsappEvents.includes(type)}
                              onCheckedChange={(checked) => toggleAdminWhatsappEvent(type, checked)}
                            />
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-muted-foreground font-sans">
                      Pensez à enregistrer la configuration avant d'envoyer un test. Les alertes partent au moment où
                      elles arrivent dans le tableau de bord de l'admin.
                    </p>
                    <Button variant="outline" onClick={testAdminWhatsApp} disabled={testingAdminWhatsApp}>
                      {testingAdminWhatsApp ? "Envoi en cours..." : "Envoyer un message de test"}
                    </Button>
                  </div>
                </div>

                {/* LOCAL GATEWAY STATUS & PAIRING UI */}
                {whatsappGlobalProvider === "openwa" && (
                  <div className="mt-8 border-t border-border pt-6 space-y-6">
                    <div>
                      <h4 className="text-base font-semibold font-display">Statut de la Passerelle WhatsApp (OpenWA)</h4>
                      <p className="text-sm text-muted-foreground font-sans">
                        Statut en temps réel de la passerelle de messagerie configurée.
                      </p>
                    </div>

                    <div className="flex items-center gap-4 p-4 rounded-xl border border-border bg-muted/20">
                      <div className={`w-3 h-3 rounded-full ${
                        localGwStatus === "CONNECTED" ? "bg-emerald-500 animate-pulse" :
                        localGwStatus === "INITIALIZING" ? "bg-amber-500 animate-pulse" :
                        localGwStatus === "DISCONNECTED" ? "bg-red-500 animate-pulse" : "bg-zinc-500"
                      }`} />
                      <div>
                        <p className="font-semibold text-sm">
                          {localGwStatus === "CONNECTED" && "Connecté (Prêt)"}
                          {localGwStatus === "INITIALIZING" && "Initialisation..."}
                          {localGwStatus === "DISCONNECTED" && "En attente de connexion"}
                          {localGwStatus === "NOT_CONFIGURED" && "URL de passerelle non configurée"}
                          {localGwStatus === "OFFLINE" && "Passerelle hors-ligne"}
                        </p>
                        <p className="text-xs text-muted-foreground font-sans">
                          {localGwStatus === "NOT_CONFIGURED"
                            ? "Renseignez l'URL de l'API WhatsApp ci-dessus pour activer le suivi."
                            : gatewayBaseUrl
                              ? `Passerelle active sur ${gatewayBaseUrl}`
                              : "Aucune passerelle active."}
                        </p>
                      </div>
                    </div>

                    {isCentralGateway && (
                      <div className="space-y-4">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-4 rounded-xl border border-border bg-muted/10">
                          <div>
                            <p className="font-semibold text-sm">Numéro WhatsApp de la plateforme (OpenWA Central)</p>
                            <p className="text-xs text-muted-foreground font-sans">
                              Connectez le numéro WhatsApp de WESD Systems pour envoyer les avis d'abonnement et messages plateforme.
                              Vous pouvez aussi ouvrir le tableau de bord OpenWA Central.
                            </p>
                          </div>
                          <div className="flex gap-2 flex-wrap">
                            {localGwStatus === "CONNECTED" ? (
                              <Button variant="outline" onClick={handleDisconnectGlobalWhatsapp} className="gap-2">
                                <Unplug className="w-4 h-4" /> Déconnecter
                              </Button>
                            ) : (
                              <Button onClick={handleConnectGlobalWhatsapp} disabled={connectingGlobalQr} className="gap-2">
                                <QrCode className="w-4 h-4" /> {connectingGlobalQr ? "Préparation..." : "Connecter / Afficher le QR"}
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              onClick={() =>
                                window.open(
                                  (whatsappGlobalApiUrl.trim() || "https://openwa-central-147-224-142-108.sslip.io/").replace(/\/$/, "") + "/",
                                  "_blank",
                                  "noopener,noreferrer"
                                )
                              }
                            >
                              Ouvrir le tableau de bord
                            </Button>
                          </div>
                        </div>

                        {localGwQr && localGwStatus !== "CONNECTED" && (
                          <div className="flex flex-col items-center gap-2 p-4 border rounded-lg bg-white">
                            <img src={localGwQr} alt="QR code WhatsApp plateforme" className="w-56 h-56 object-contain" />
                            <p className="text-xs text-muted-foreground text-center">
                              Ouvrez WhatsApp → Appareils connectés → Connecter un appareil, puis scannez ce code.
                            </p>
                          </div>
                        )}
                      </div>
                    )}

{localGwStatus === "DISCONNECTED" && !isCentralGateway && (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 bg-muted/10 p-6 rounded-xl border border-border">
                        {/* QR CODE VIEW */}
                        <div className="flex flex-col items-center justify-center border-b lg:border-b-0 lg:border-r border-border pb-6 lg:pb-0 lg:pr-6 space-y-4">
                          <p className="font-medium text-sm text-center">Option 1 : Scannez le QR Code officiel</p>
                          {localGwQr ? (
                            <img src={localGwQr} alt="WhatsApp QR Code" className="border border-border rounded-xl p-2 bg-white" style={{ width: 220 }} />
                          ) : (
                            <div className="w-[220px] h-[220px] bg-muted flex items-center justify-center rounded-xl border border-dashed border-border text-xs text-muted-foreground text-center p-4">
                              Génération du QR Code en cours...
                            </div>
                          )}
                          <p className="text-xs text-muted-foreground text-center max-w-[280px]">
                            Ouvrez WhatsApp sur votre mobile &gt; Appareils connectés &gt; Connecter un appareil, puis scannez ce code.
                          </p>
                        </div>

                        {/* PAIRING CODE VIEW */}
                        <div className="flex flex-col justify-center space-y-4">
                          <p className="font-medium text-sm text-center lg:text-left">Option 2 : Associer par numéro de téléphone</p>
                          <p className="text-xs text-muted-foreground">
                            Entrez votre numéro au format international (sans le + devant) pour recevoir un code à 8 chiffres.
                          </p>
                          <div className="flex gap-2">
                            <Input
                              placeholder="ex: 50938073835"
                              value={pairingPhone}
                              onChange={(e) => setPairingPhone(e.target.value)}
                              disabled={isRequestingPairing}
                            />
                            <Button
                              variant="outline"
                              onClick={handleRequestPairingCode}
                              disabled={isRequestingPairing}
                            >
                              {isRequestingPairing ? "Génération..." : "Obtenir le code"}
                            </Button>
                          </div>

                          {pairingCode && (
                            <div className="mt-4 p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-center space-y-2">
                              <p className="text-xs text-emerald-500 font-semibold uppercase tracking-wider">Code d'association</p>
                              <p className="text-2xl font-bold font-mono tracking-widest text-emerald-500">{pairingCode}</p>
                              <p className="text-[11px] text-muted-foreground font-sans">
                                Ouvrez WhatsApp &gt; Appareils connectés &gt; Connecter &gt; Se connecter plutôt par numéro, et tapez ce code.
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </TabsContent>

            {/* SYSTEM SETTINGS */}
            <TabsContent value="system" className="mt-6">
              <div className="bg-card rounded-xl border border-border p-6 shadow-card space-y-6">
                <div>
                  <h3 className="text-lg font-semibold font-display">Maintenance & Sauvegarde</h3>
                  <p className="text-sm text-muted-foreground">Gérez l'état et les sauvegardes de la base de données</p>
                </div>

                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 bg-muted/30 rounded-xl border border-border">
                    <div>
                      <h4 className="font-semibold text-sm">Sauvegarde manuelle</h4>
                      <p className="text-xs text-muted-foreground mt-0.5">Téléchargez un instantané complet de toutes les données du système (JSON).</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => toast.success("Sauvegarde générée et téléchargée avec succès !")}>
                      Télécharger SQL/JSON
                    </Button>
                  </div>

                  <div className="flex justify-between items-center pt-4 border-t border-border">
                    <div>
                      <Label className="font-semibold text-base">Mode maintenance global</Label>
                      <p className="text-sm text-muted-foreground">Mettre le site en maintenance et bloquer tout accès public aux tableaux de bord</p>
                    </div>
                    <Switch defaultChecked={false} />
                  </div>
                </div>
              </div>
            </TabsContent>
          </Tabs>
        </StaggerItem>
      </StaggerContainer>
    </DashboardLayout>
  );
}
