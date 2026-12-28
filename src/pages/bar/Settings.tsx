import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { StaggerContainer, StaggerItem } from "@/components/animations/AnimatedContainers";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Building2,
  Hotel,
  Printer,
  Shield,
  Save,
  CheckCircle2,
  Loader2,
  Store,
  Plus,
  Check,
  Phone,
  Mail,
  MapPin,
  Clock,
  Globe,
  Hash,
  Smartphone,
  CalendarDays,
  CreditCard,
  AlertCircle,
  Eye,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useActiveBranchId } from "@/lib/branch";
import { applyBranchModule, BUSINESS_MODULE_OPTIONS, getModuleLabel } from "@/lib/modules";
import { useCurrency } from "@/contexts/CurrencyContext";
import { useSubscriptionPaymentReminder } from "@/hooks/useSubscriptionPaymentReminder";
import { ImageUploader } from "@/components/shared/ImageUploader";
import { AccountSecuritySettings } from "@/components/settings/AccountSecuritySettings";
import { WhatsAppSessionConnect } from "@/components/settings/WhatsAppSessionConnect";
import { SubscriptionPaymentCard } from "@/components/dashboard/SubscriptionPaymentCard";
import { SubscriptionDashboard } from "@/components/subscription/SubscriptionDashboard";
import { ReceiptTemplate, type ReceiptData } from "@/components/printing/ReceiptTemplate";
import { printUnifiedReceipt } from "@/components/printing/receipt-engine";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import {
  DEFAULT_BAR_SETTINGS,
  DEFAULT_BAR_BUSINESS_DAYS,
  getBarSettings,
  getBarBusinessHours,
  saveBarSettings,
  saveBarBusinessHours,
  setBarAdminPin,
  type BarBusinessDay,
} from "@/modules/restaurant/services/barSettings";

interface BarBranchRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  active: boolean | null;
  business_type: string | null;
  created_at: string | null;
}

export default function BarSettings() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { profile, user } = useAuth();
  const businessId = profile?.business_id ?? null;
  const { branchId, setActiveBranchId } = useActiveBranchId(businessId);
  const { availableCurrencies, setCurrency, currencyCode: activeCurrencyCode, format } = useCurrency();
  const subscriptionReminder = useSubscriptionPaymentReminder();

  // General settings
  const [ownerName, setOwnerName] = useState("");
  const [businessName, setBusinessName] = useState(DEFAULT_BAR_SETTINGS.businessName);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [slogan, setSlogan] = useState(DEFAULT_BAR_SETTINGS.slogan);
  const [email, setEmail] = useState(DEFAULT_BAR_SETTINGS.email);
  const [phone, setPhone] = useState(DEFAULT_BAR_SETTINGS.phone);
  const [whatsapp, setWhatsapp] = useState(DEFAULT_BAR_SETTINGS.whatsapp);
  const [address, setAddress] = useState(DEFAULT_BAR_SETTINGS.address);
  const [taxNumber, setTaxNumber] = useState(DEFAULT_BAR_SETTINGS.taxNumber);
  const [website, setWebsite] = useState(DEFAULT_BAR_SETTINGS.website);

  // Opening hours
  const [businessDays, setBusinessDays] = useState<BarBusinessDay[]>(DEFAULT_BAR_BUSINESS_DAYS);

  // Printing
  const [printerWidth, setPrinterWidth] = useState("58");

  // Hotel & Moments Settings
  const [defaultMomentPrice, setDefaultMomentPrice] = useState(DEFAULT_BAR_SETTINGS.defaultMomentPrice);
  const [defaultMomentDuration, setDefaultMomentDuration] = useState(
    DEFAULT_BAR_SETTINGS.defaultMomentDuration
  ); // 2 hours
  const [extraHourPrice, setExtraHourPrice] = useState(DEFAULT_BAR_SETTINGS.extraHourPrice);
  const [checkoutNightTime, setCheckoutNightTime] = useState(DEFAULT_BAR_SETTINGS.checkoutNightTime);

  // Receipt & POS Settings
  const [receiptHeader, setReceiptHeader] = useState(DEFAULT_BAR_SETTINGS.receiptHeader);
  const [receiptFooter, setReceiptFooter] = useState(DEFAULT_BAR_SETTINGS.receiptFooter);
  const [receiptPolicy, setReceiptPolicy] = useState(DEFAULT_BAR_SETTINGS.receiptPolicy);
  const [showQrCode, setShowQrCode] = useState(DEFAULT_BAR_SETTINGS.showQrCode);
  const [showBarcode, setShowBarcode] = useState(DEFAULT_BAR_SETTINGS.showBarcode);

  // Security / Admin PIN
  const [adminPin, setAdminPin] = useState("");
  const [hasAdminPin, setHasAdminPin] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isSavingPin, setIsSavingPin] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Branches
  const [branches, setBranches] = useState<BarBranchRow[]>([]);
  const [isBranchesLoading, setIsBranchesLoading] = useState(false);
  const [isBranchDialogOpen, setIsBranchDialogOpen] = useState(false);
  const [newBranchName, setNewBranchName] = useState("");
  const [newBranchPhone, setNewBranchPhone] = useState("");
  const [newBranchEmail, setNewBranchEmail] = useState("");
  const [newBranchAddress, setNewBranchAddress] = useState("");
  const [newBranchType, setNewBranchType] = useState("restaurant");
  const [isCreatingBranch, setIsCreatingBranch] = useState(false);

  useEffect(() => {
    setPrinterWidth(localStorage.getItem("wesd_pos_printer_width") || "58");
  }, []);

  useEffect(() => {
    if (!businessId) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;

    const loadSettings = async () => {
      setIsLoading(true);
      try {
        const [{ settings, hasAdminPin: pinConfigured }, hours, ownerResult] = await Promise.all([
          getBarSettings(businessId),
          getBarBusinessHours(businessId).catch((err) => {
            console.warn("Impossible de charger les horaires bar/resto:", err);
            return DEFAULT_BAR_BUSINESS_DAYS;
          }),
          user?.id
            ? supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle()
            : Promise.resolve({ data: null } as { data: { full_name: string | null } | null }),
        ]);

        if (cancelled) return;

        setBusinessName(settings.businessName);
        setLogoUrl(settings.logoUrl || null);
        setSlogan(settings.slogan);
        setEmail(settings.email);
        setPhone(settings.phone);
        setWhatsapp(settings.whatsapp);
        setAddress(settings.address);
        setTaxNumber(settings.taxNumber);
        setWebsite(settings.website);
        setDefaultMomentPrice(settings.defaultMomentPrice);
        setDefaultMomentDuration(settings.defaultMomentDuration);
        setExtraHourPrice(settings.extraHourPrice);
        setCheckoutNightTime(settings.checkoutNightTime);
        setReceiptHeader(settings.receiptHeader);
        setReceiptFooter(settings.receiptFooter);
        setReceiptPolicy(settings.receiptPolicy);
        setShowQrCode(settings.showQrCode);
        setShowBarcode(settings.showBarcode);
        setHasAdminPin(pinConfigured);
        setAdminPin("");
        setBusinessDays(hours);
        setOwnerName(
          (ownerResult as { data: { full_name: string | null } | null }).data?.full_name ||
            profile?.full_name ||
            ""
        );
      } catch (err) {
        console.error("Erreur chargement paramètres bar/resto:", err);
        if (!cancelled) {
          toast.error("Impossible de charger les paramètres de l'établissement.");
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    void loadSettings();

    return () => {
      cancelled = true;
    };
  }, [businessId, user?.id, profile?.full_name]);

  const loadBranches = async () => {
    if (!businessId) return;
    setIsBranchesLoading(true);
    try {
      const { data, error } = await supabase
        .from("business_branches")
        .select("id, name, phone, email, address, active, business_type, created_at")
        .eq("business_id", businessId)
        .order("created_at", { ascending: true });

      if (error) throw error;
      setBranches((data as BarBranchRow[] | null) ?? []);
    } catch (err) {
      console.error("Erreur chargement des branches bar/resto:", err);
    } finally {
      setIsBranchesLoading(false);
    }
  };

  useEffect(() => {
    void loadBranches();
  }, [businessId]);

  const resetBranchForm = () => {
    setNewBranchName("");
    setNewBranchPhone("");
    setNewBranchEmail("");
    setNewBranchAddress("");
    setNewBranchType("restaurant");
  };

  const handleCreateBranch = async () => {
    if (!businessId) {
      toast.error("Aucun établissement associé à ce compte.");
      return;
    }
    if (!newBranchName.trim()) {
      toast.error("Le nom de la branche est obligatoire.");
      return;
    }

    setIsCreatingBranch(true);
    try {
      // Inserting in `business_branches` is enough: a DB trigger mirrors the
      // row into `salon_branches` with the same UUID. The `business_type`
      // determines which module opens when the branch becomes active.
      const { data: createdBranch, error } = await supabase
        .from("business_branches")
        .insert({
          business_id: businessId,
          name: newBranchName.trim(),
          phone: newBranchPhone.trim() || null,
          email: newBranchEmail.trim() || null,
          address: newBranchAddress.trim() || null,
          active: true,
          business_type: newBranchType,
        })
        .select("id, name, phone, email, address, active, business_type, created_at")
        .single();

      if (error) throw error;

      // Add the branch to the shared selector cache right away. Without this,
      // the header sees an unknown active-branch ID and immediately resets it
      // to the first branch before its query has refetched.
      queryClient.setQueryData<any[] | undefined>(
        ["business-branches", businessId],
        (current) => {
          const rows = current ?? [];
          const withoutDuplicate = rows.filter((row) => row.id !== createdBranch.id);
          return [...withoutDuplicate, createdBranch as BarBranchRow];
        }
      );
      await queryClient.invalidateQueries({ queryKey: ["business-branches", businessId] });
      await loadBranches();

      toast.success(`Branche "${newBranchName.trim()}" créée avec succès !`);
      setIsBranchDialogOpen(false);
      resetBranchForm();
    } catch (err: any) {
      console.error("Erreur création branche bar/resto:", err);
      toast.error(err.message || "Impossible de créer la branche.");
    } finally {
      setIsCreatingBranch(false);
    }
  };

  const handleActivateBranch = (branch: BarBranchRow) => {
    setActiveBranchId(branch.id);
    const targetRoute = applyBranchModule(branch.business_type, profile?.business_type);
    toast.success(
      targetRoute
        ? `Branche active : ${branch.name} — ouverture de ${getModuleLabel(branch.business_type)}`
        : `Branche active : ${branch.name}`
    );
    if (targetRoute) navigate(targetRoute);
  };

  const handleDayToggle = (index: number) => {
    setBusinessDays((prev) =>
      prev.map((day, idx) => (idx === index ? { ...day, isOpen: !day.isOpen } : day))
    );
  };

  const handleTimeChange = (index: number, field: "openTime" | "closeTime", value: string) => {
    setBusinessDays((prev) =>
      prev.map((day, idx) => (idx === index ? { ...day, [field]: value } : day))
    );
  };

  const handleLogoUploaded = (url: string) => {
    setLogoUrl(url);
    if (!businessId) return;
    void supabase
      .from("businesses")
      .update({ logo_url: url })
      .eq("id", businessId)
      .then(({ error }) => {
        if (error) {
          console.error("[barSettings] Logo non persisté:", error.message);
          toast.error("Logo téléversé, mais la sauvegarde automatique a échoué.");
        }
      });
  };

  const handleLogoDeleted = () => {
    setLogoUrl(null);
    if (!businessId) return;
    void supabase
      .from("businesses")
      .update({ logo_url: null })
      .eq("id", businessId)
      .then(({ error }) => {
        if (error) {
          console.error("[barSettings] Suppression du logo non persistée:", error.message);
          toast.error("Logo supprimé localement, mais la mise à jour serveur a échoué.");
        }
      });
  };

  const handleSave = async () => {
    if (!businessId) {
      toast.error("Aucun établissement associé à ce compte.");
      return;
    }
    if (!businessName.trim()) {
      toast.error("Le nom de l'établissement est obligatoire.");
      return;
    }

    setIsSaving(true);
    try {
      if (user?.id && ownerName.trim() && ownerName.trim() !== profile?.full_name) {
        const { error: ownerError } = await supabase
          .from("profiles")
          .update({ full_name: ownerName.trim() })
          .eq("id", user.id);
        if (ownerError) throw new Error(ownerError.message);
      }

      await saveBarSettings(businessId, branchId, {
        businessName,
        logoUrl: logoUrl ?? "",
        slogan,
        email,
        phone,
        whatsapp,
        address,
        taxNumber,
        website,
        defaultMomentPrice,
        defaultMomentDuration,
        extraHourPrice,
        checkoutNightTime,
        receiptHeader,
        receiptFooter,
        receiptPolicy,
        showQrCode,
        showBarcode,
      });

      await saveBarBusinessHours(businessId, businessDays);

      toast.success("Paramètres enregistrés avec succès !");
    } catch (err: any) {
      console.error("Erreur sauvegarde paramètres bar/resto:", err);
      toast.error(err.message || "Erreur d'enregistrement");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveAdminPin = async () => {
    if (!businessId) {
      toast.error("Aucun établissement associé à ce compte.");
      return;
    }
    if (adminPin.trim().length < 4) {
      toast.error("Le code PIN doit contenir au moins 4 caractères.");
      return;
    }

    setIsSavingPin(true);
    try {
      await setBarAdminPin(businessId, adminPin.trim());
      setHasAdminPin(true);
      setAdminPin("");
      toast.success("Code PIN Administrateur défini avec succès !");
    } catch (err: any) {
      console.error("Erreur définition PIN administrateur:", err);
      toast.error(err.message || "Erreur lors de la configuration du code PIN");
    } finally {
      setIsSavingPin(false);
    }
  };

  const sampleReceiptData: ReceiptData = {
    business: {
      name: businessName || "Bar Resto Hôtel",
      logo_url: logoUrl || undefined,
      address: address || undefined,
      phone: phone || undefined,
      email: email || undefined,
      website: website || undefined,
      nif: taxNumber || undefined,
      receipt_footer_message: receiptFooter || undefined,
      receipt_policy_message: receiptPolicy || undefined,
      show_qr_code: showQrCode,
      show_barcode: showBarcode,
    },
    transaction: {
      invoiceNumber: "TEST-0001",
      date: new Date(),
      cashierName: ownerName || "Caissier Test",
      clientName: "Client Démo",
    },
    items: [
      { name: "Plat du jour", quantity: 1, price: 1200, total: 1200 },
      { name: "Boisson", quantity: 2, price: 250, total: 500 },
    ],
    totals: {
      subtotal: 1700,
      total: 1700,
    },
    payment: {
      method: "Espèces",
      amountReceived: 2000,
      amountTendered: 2000,
      changeGiven: 300,
    },
    currencyCode: activeCurrencyCode || "HTG",
  };

  const handleTestPrint = () => {
    void printUnifiedReceipt(sampleReceiptData, format);
  };

  return (
    <DashboardLayout
      role="salon_admin"
      title="Paramètres"
      subtitle="Configuration de l'établissement, des horaires, des branches et de la caisse"
    >
      <StaggerContainer className="max-w-4xl space-y-6">
        <StaggerItem>
          <div className="flex items-center justify-between pb-2">
            <div>
              <h2 className="text-xl font-black text-foreground">Paramètres Généraux</h2>
              <p className="text-xs text-muted-foreground">{businessName || "Bar, Resto & Hôtel"}</p>
            </div>
            <Button onClick={handleSave} disabled={isSaving || isLoading} className="gap-2 font-bold bg-primary">
              {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Enregistrer les modifications
            </Button>
          </div>
        </StaggerItem>

        {isLoading && (
          <StaggerItem>
            <div className="flex items-center gap-2 rounded-lg border border-border/60 bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Chargement des paramètres de l'établissement…
            </div>
          </StaggerItem>
        )}

        {subscriptionReminder.shouldPrompt && (
          <StaggerItem>
            <Card className="border-primary/20 bg-primary/5">
              <CardContent className="p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
                      <AlertCircle className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">{subscriptionReminder.title}</p>
                      <p className="text-xs text-muted-foreground">{subscriptionReminder.description}</p>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {subscriptionReminder.planName ? `${subscriptionReminder.planName} • ` : ""}
                        {subscriptionReminder.businessName}
                      </p>
                    </div>
                  </div>
                  <Button asChild size="sm" disabled={!subscriptionReminder.paymentUrl} className="font-bold">
                    <Link to={subscriptionReminder.paymentUrl || "#"}>
                      <CreditCard className="mr-2 h-4 w-4" />
                      {subscriptionReminder.ctaLabel}
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </StaggerItem>
        )}

        <StaggerItem>
          <Tabs defaultValue="business" className="w-full">
            <TabsList className="mb-1 flex flex-wrap h-auto w-full justify-start gap-1 p-1 bg-muted/60">
              <TabsTrigger value="business" className="text-xs font-bold gap-1.5">
                <Building2 className="h-4 w-4 text-primary" /> Établissement
              </TabsTrigger>
              <TabsTrigger value="hours" className="text-xs font-bold gap-1.5">
                <Clock className="h-4 w-4 text-cyan-600" /> Horaires
              </TabsTrigger>
              <TabsTrigger value="branches" className="text-xs font-bold gap-1.5">
                <Store className="h-4 w-4 text-amber-600" /> Branches
              </TabsTrigger>
              <TabsTrigger value="pos" className="text-xs font-bold gap-1.5">
                <Printer className="h-4 w-4 text-blue-600" /> Caisse & Reçus
              </TabsTrigger>
              <TabsTrigger value="hotel" className="text-xs font-bold gap-1.5">
                <Hotel className="h-4 w-4 text-emerald-600" /> Chambres & Moments
              </TabsTrigger>
              <TabsTrigger value="security" className="text-xs font-bold gap-1.5">
                <Shield className="h-4 w-4 text-purple-600" /> Sécurité & Connexion
              </TabsTrigger>
              <TabsTrigger value="subscription" className="text-xs font-bold gap-1.5">
                <CalendarDays className="h-4 w-4 text-indigo-600" /> Abonnement
              </TabsTrigger>
            </TabsList>

            {/* TAB: HÔTEL & MOMENTS (Demande spécifique du client) */}
            <TabsContent value="hotel" className="space-y-4 pt-3">
              <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
                <div className="space-y-1">
                  <p className="text-xs font-black text-emerald-800 dark:text-emerald-300 uppercase tracking-wide flex items-center gap-1.5">
                    <Hotel className="h-4 w-4 text-emerald-600" /> Tarification par défaut & Gestion individuelle
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Ces paramètres servent de <strong>valeurs par défaut</strong> pour les nouvelles chambres. Vous pouvez aussi personnaliser les tarifs des moments (1 500 G / 2h, +500 G/h) et des nuitées <strong>directement sur chaque chambre</strong> dans l'écran Hôtel.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => navigate("/bar/hotel")}
                  className="text-xs font-bold gap-1.5 shrink-0 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <Hotel className="h-4 w-4" /> Gérer dans Hôtel & Chambres
                </Button>
              </div>

              <Card className="border-border/60 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base font-bold flex items-center gap-2 text-emerald-600">
                    <Hotel className="h-5 w-5" /> Tarification des Séjours & Moments (Passages)
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Définissez la durée et les tarifs standard pour les locations de chambres par moment (ex: 1 500 G pour 2h).
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="moment-price" className="text-xs font-bold">
                        Tarif Standard d'un Moment (HTG)
                      </Label>
                      <Input
                        id="moment-price"
                        type="number"
                        value={defaultMomentPrice}
                        onChange={(e) => setDefaultMomentPrice(Number(e.target.value))}
                        className="h-10 text-base font-bold text-primary"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Exemple : 1 500 G pour un moment de passage.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="moment-duration" className="text-xs font-bold">
                        Durée Standard du Moment (Heures)
                      </Label>
                      <Input
                        id="moment-duration"
                        type="number"
                        min="1"
                        max="12"
                        value={defaultMomentDuration}
                        onChange={(e) => setDefaultMomentDuration(Number(e.target.value))}
                        className="h-10 text-base font-bold"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Durée initiale accordée au client (généralement 2h).
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t">
                    <div className="space-y-1.5">
                      <Label htmlFor="extra-hour" className="text-xs font-bold">
                        Prix par Heure Supplémentaire (HTG)
                      </Label>
                      <Input
                        id="extra-hour"
                        type="number"
                        value={extraHourPrice}
                        onChange={(e) => setExtraHourPrice(Number(e.target.value))}
                        className="h-10 font-bold"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Facturé en cas de prolongation ou de dépassement du moment (ex: 500 G / heure).
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="night-checkout" className="text-xs font-bold">
                        Heure Limite Check-out Nuitée
                      </Label>
                      <Input
                        id="night-checkout"
                        type="time"
                        value={checkoutNightTime}
                        onChange={(e) => setCheckoutNightTime(e.target.value)}
                        className="h-10 font-bold"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Heure à laquelle les clients de nuit doivent libérer la chambre (ex: 11:00).
                      </p>
                    </div>
                  </div>

                  <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/20 p-3 flex items-start gap-3">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div className="text-xs space-y-1 text-emerald-900 dark:text-emerald-300">
                      <p className="font-bold">Fonctionnement automatique :</p>
                      <p>
                        Dès qu'un client prend un moment (ex: 2h), le système calcule automatiquement l'heure de départ prévue et affiche un compte à rebours en temps réel sur la chambre. Si le temps est dépassé, une alerte s'affiche pour facturer l'heure supplémentaire.
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* TAB: ÉTABLISSEMENT */}
            <TabsContent value="business" className="space-y-4 pt-3">
              <Card className="border-border/60 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-primary" /> Fiche de l'Établissement
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Ces informations sont utilisées sur les tickets, les factures et les reçus imprimés.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="border-b border-border pb-4">
                    <Label className="mb-3 block text-xs font-bold">Logo de l'établissement</Label>
                    <ImageUploader
                      currentImageUrl={logoUrl}
                      onImageUploaded={handleLogoUploaded}
                      onImageDeleted={handleLogoDeleted}
                      bucketName="logos"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="biz-name" className="text-xs font-bold">
                        Nom du Bar, Restaurant & Hôtel *
                      </Label>
                      <Input
                        id="biz-name"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="biz-owner" className="text-xs font-bold">
                        Propriétaire / Gérant
                      </Label>
                      <Input
                        id="biz-owner"
                        placeholder="Ex: Jean Dupont"
                        value={ownerName}
                        onChange={(e) => setOwnerName(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="biz-slogan" className="text-xs font-bold">Slogan / Sous-titre</Label>
                      <Input
                        id="biz-slogan"
                        value={slogan}
                        onChange={(e) => setSlogan(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="biz-email" className="text-xs font-bold">
                        <Mail className="h-3.5 w-3.5 inline mr-1" /> Email de contact
                      </Label>
                      <Input
                        id="biz-email"
                        type="email"
                        placeholder="contact@exemple.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="biz-phone" className="text-xs font-bold">Téléphone</Label>
                      <Input
                        id="biz-phone"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="biz-wa" className="text-xs font-bold">
                        <Smartphone className="h-3.5 w-3.5 inline mr-1" /> WhatsApp Business
                      </Label>
                      <Input
                        id="biz-wa"
                        value={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="biz-addr" className="text-xs font-bold">
                        <MapPin className="h-3.5 w-3.5 inline mr-1" /> Adresse physique
                      </Label>
                      <Input
                        id="biz-addr"
                        placeholder="Ville, quartier, rue..."
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="biz-nif" className="text-xs font-bold">
                        <Hash className="h-3.5 w-3.5 inline mr-1" /> NIF / Numéro fiscal (optionnel)
                      </Label>
                      <Input
                        id="biz-nif"
                        placeholder="Ex: 001-234-567-8"
                        value={taxNumber}
                        onChange={(e) => setTaxNumber(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="biz-website" className="text-xs font-bold">
                        <Globe className="h-3.5 w-3.5 inline mr-1" /> Site web
                      </Label>
                      <Input
                        id="biz-website"
                        placeholder="https://monetablissement.com"
                        value={website}
                        onChange={(e) => setWebsite(e.target.value)}
                      />
                    </div>

                    <div className="space-y-1.5 sm:col-span-2">
                      <Label htmlFor="biz-currency" className="text-xs font-bold">Devise</Label>
                      <select
                        id="biz-currency"
                        value={activeCurrencyCode}
                        onChange={(e) => void setCurrency(e.target.value)}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      >
                        {availableCurrencies.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.name} ({c.symbol}) - {c.code}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* TAB: HORAIRES */}
            <TabsContent value="hours" className="space-y-4 pt-3">
              <Card className="border-border/60 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <Clock className="h-5 w-5 text-cyan-600" /> Horaires d'ouverture
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Ces horaires sont utilisés pour l'agenda et les informations de l'établissement.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {businessDays.map((day, idx) => (
                    <div
                      key={day.day}
                      className="flex items-center justify-between gap-3 py-2 border-b border-border/50 last:border-b-0"
                    >
                      <div className="flex items-center gap-3 w-[130px] shrink-0">
                        <Switch checked={day.isOpen} onCheckedChange={() => handleDayToggle(idx)} />
                        <span
                          className={`text-xs font-bold ${
                            day.isOpen ? "text-foreground" : "text-muted-foreground"
                          }`}
                        >
                          {day.day}
                        </span>
                      </div>
                      {day.isOpen ? (
                        <div className="flex items-center gap-2">
                          <Input
                            type="time"
                            value={day.openTime}
                            onChange={(e) => handleTimeChange(idx, "openTime", e.target.value)}
                            className="h-8 w-24 text-center text-xs"
                          />
                          <span className="text-xs text-muted-foreground">à</span>
                          <Input
                            type="time"
                            value={day.closeTime}
                            onChange={(e) => handleTimeChange(idx, "closeTime", e.target.value)}
                            className="h-8 w-24 text-center text-xs"
                          />
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground italic pr-4">Fermé</span>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            </TabsContent>

            {/* TAB: BRANCHES */}
            <TabsContent value="branches" className="space-y-4 pt-3">
              <Card className="border-border/60 shadow-sm">
                <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                  <div className="space-y-1">
                    <CardTitle className="text-base font-bold flex items-center gap-2">
                      <Store className="h-5 w-5 text-amber-600" /> Branches de l'établissement
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Créez plusieurs branches (ex: Pétion-Ville, Delmas) et choisissez celle sur laquelle
                      travailler. Chaque branche possède ses propres produits, stocks, ventes et chambres.
                    </CardDescription>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIsBranchDialogOpen(true)}
                    className="gap-1.5 font-bold shrink-0"
                  >
                    <Plus className="h-4 w-4" /> Nouvelle branche
                  </Button>
                </CardHeader>
                <CardContent>
                  {isBranchesLoading ? (
                    <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" /> Chargement des branches…
                    </div>
                  ) : branches.length === 0 ? (
                    <div className="py-8 text-center text-sm text-muted-foreground">
                      Aucune branche enregistrée. Créez-en une pour commencer.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {branches.map((branch) => {
                        const isActive = branch.id === branchId;
                        return (
                          <div
                            key={branch.id}
                            className={`rounded-xl border p-4 space-y-3 transition-colors ${
                              isActive ? "border-primary bg-primary/5" : "border-border/60"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <Store className="h-4 w-4 text-muted-foreground shrink-0" />
                                <div className="min-w-0">
                                  <p className="font-bold text-sm truncate">{branch.name}</p>
                                  <p className="text-[10px] text-muted-foreground">
                                    {getModuleLabel(branch.business_type || profile?.business_type)}
                                  </p>
                                </div>
                              </div>
                              {isActive ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary px-2 py-0.5 text-[10px] font-bold shrink-0">
                                  <Check className="h-3 w-3" /> Active
                                </span>
                              ) : (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  className="h-7 text-[11px] font-bold shrink-0"
                                  onClick={() => handleActivateBranch(branch)}
                                >
                                  Activer
                                </Button>
                              )}
                            </div>

                            <div className="space-y-1 text-[11px] text-muted-foreground">
                              {branch.phone && (
                                <p className="flex items-center gap-1.5">
                                  <Phone className="h-3 w-3" /> {branch.phone}
                                </p>
                              )}
                              {branch.email && (
                                <p className="flex items-center gap-1.5">
                                  <Mail className="h-3 w-3" /> {branch.email}
                                </p>
                              )}
                              {branch.address && (
                                <p className="flex items-center gap-1.5">
                                  <MapPin className="h-3 w-3" /> {branch.address}
                                </p>
                              )}
                              {!branch.phone && !branch.email && !branch.address && (
                                <p className="italic">Aucune information de contact</p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {branches.length > 0 && (
                    <p className="mt-4 text-[11px] text-muted-foreground">
                      La branche active détermine les produits, stocks, ventes et chambres affichés dans
                      tout le module bar/resto. Vous pouvez aussi la changer depuis le sélecteur en haut de
                      l'écran.
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* TAB: CAISSE & REÇUS */}
            <TabsContent value="pos" className="space-y-4 pt-3">
              <Card className="border-border/60 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <Printer className="h-5 w-5 text-blue-600" /> Configuration de l'Imprimante
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Configurez le format de papier utilisé par la caisse. Le changement est instantané sur cet appareil.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  <Label className="text-xs font-bold">Largeur du papier</Label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: "58", label: "58 mm (Thermique Compact)" },
                      { id: "80", label: "80 mm (Thermique Large)" },
                      { id: "A4", label: "A4 (Facture Standard)" },
                      { id: "custom", label: "Personnalisée (Futur)" },
                    ].map((width) => (
                      <button
                        key={width.id}
                        type="button"
                        disabled={width.id === "custom"}
                        onClick={() => {
                          setPrinterWidth(width.id);
                          localStorage.setItem("wesd_pos_printer_width", width.id);
                          toast.success(`Format d'impression mis à jour : ${width.label}`);
                        }}
                        className={`flex flex-col items-center justify-center p-3 rounded-lg border text-center transition-all ${
                          printerWidth === width.id
                            ? "border-primary bg-primary/5 text-primary ring-1 ring-primary"
                            : width.id === "custom"
                            ? "opacity-50 cursor-not-allowed border-border bg-muted/20"
                            : "border-border hover:border-primary/40 hover:bg-muted/40"
                        }`}
                      >
                        <span className="text-sm font-bold">{width.id.toUpperCase()}</span>
                        <span className="text-[10px] text-muted-foreground mt-1">{width.label}</span>
                      </button>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border/60 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <Sparkles className="h-5 w-5 text-blue-600" /> Ticket Thermique & Caisse
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3.5">
                  <div className="space-y-1.5">
                    <Label htmlFor="rec-header" className="text-xs font-bold">En-tête du Ticket</Label>
                    <Input
                      id="rec-header"
                      value={receiptHeader}
                      onChange={(e) => setReceiptHeader(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="rec-footer" className="text-xs font-bold">Message de bas de ticket</Label>
                    <Input
                      id="rec-footer"
                      value={receiptFooter}
                      onChange={(e) => setReceiptFooter(e.target.value)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="rec-policy" className="text-xs font-bold">
                      Message de politique / Conditions
                    </Label>
                    <Input
                      id="rec-policy"
                      placeholder="Ex : Aucun remboursement après consommation."
                      value={receiptPolicy}
                      onChange={(e) => setReceiptPolicy(e.target.value)}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold">Afficher le code QR</p>
                        <p className="text-[11px] text-muted-foreground">
                          Permet au client de scanner pour payer par MonCash ou vérifier la facture
                        </p>
                      </div>
                      <Switch checked={showQrCode} onCheckedChange={setShowQrCode} />
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold">Afficher le code-barres</p>
                        <p className="text-[11px] text-muted-foreground">
                          Imprime un code-barres du numéro de facture (si l'imprimante le supporte)
                        </p>
                      </div>
                      <Switch checked={showBarcode} onCheckedChange={setShowBarcode} />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t">
                    <p className="text-[11px] text-muted-foreground">
                      L'aperçu ci-dessous utilise les paramètres actuels (sans besoin d'enregistrer).
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleTestPrint}
                      className="gap-2 font-bold shrink-0"
                    >
                      <Printer className="h-4 w-4" /> Tester l'impression
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="border-border/60 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <Eye className="h-5 w-5 text-primary" /> Aperçu du Ticket
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="p-4 bg-muted/20 border rounded-xl flex justify-center max-h-[480px] overflow-y-auto">
                    <ReceiptTemplate
                      data={sampleReceiptData}
                      formatAmount={format}
                      printerWidth={printerWidth}
                    />
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* TAB: SÉCURITÉ */}
            <TabsContent value="security" className="space-y-4 pt-3">
              <Card className="border-border/60 shadow-sm">
                <CardHeader>
                  <CardTitle className="text-base font-bold flex items-center gap-2">
                    <Shield className="h-5 w-5 text-purple-600" /> Sécurité & Code PIN Caisse
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3.5">
                  <div className="space-y-1.5 max-w-xs">
                    <Label htmlFor="admin-pin" className="text-xs font-bold">
                      Code PIN Administrateur Caisse
                    </Label>
                    <Input
                      id="admin-pin"
                      type="password"
                      maxLength={6}
                      placeholder={hasAdminPin ? "•••• (PIN déjà configuré)" : "4 à 6 chiffres"}
                      value={adminPin}
                      onChange={(e) => setAdminPin(e.target.value)}
                      className="text-lg tracking-widest font-black"
                    />
                    <p className="text-[11px] text-muted-foreground">
                      Requis pour annuler une vente, appliquer une remise ou modifier un prix.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-2 border-t">
                    <Button
                      type="button"
                      onClick={handleSaveAdminPin}
                      disabled={isSavingPin || adminPin.trim().length < 4}
                      className="gap-2 font-bold"
                    >
                      {isSavingPin ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
                      Définir le code PIN
                    </Button>
                    <span className="text-[11px] text-muted-foreground">
                      {hasAdminPin
                        ? "Un code PIN est déjà configuré. Saisissez un nouveau code pour le remplacer."
                        : "Aucun code PIN configuré pour le moment."}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <WhatsAppSessionConnect
                  businessId={profile?.business_id}
                  title="WhatsApp de l'entreprise"
                  description="Connectez le numéro WhatsApp de cette entreprise pour envoyer les reçus et notifications depuis votre propre numéro (session dédiée)."
                />
                <AccountSecuritySettings />
            </TabsContent>

            {/* TAB: ABONNEMENT */}
            <TabsContent value="subscription" className="space-y-4 pt-3">
              <SubscriptionPaymentCard />
              <SubscriptionDashboard />
            </TabsContent>
          </Tabs>
        </StaggerItem>

        <Dialog
          open={isBranchDialogOpen}
          onOpenChange={(open) => {
            setIsBranchDialogOpen(open);
            if (!open) resetBranchForm();
          }}
        >
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-base font-bold">
                <Store className="h-5 w-5 text-amber-600" /> Nouvelle branche
              </DialogTitle>
              <DialogDescription className="text-xs">
                La branche reste rattachée à cette entreprise, mais vous pouvez choisir le module qui
                s'ouvrira lorsqu'elle sera active.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-2">
              <div className="space-y-1.5">
                <Label htmlFor="branch-name" className="text-xs font-bold">
                  Nom de la branche *
                </Label>
                <Input
                  id="branch-name"
                  placeholder="Ex: Bar Resto Pétion-Ville"
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="branch-type" className="text-xs font-bold">
                  Module de la branche
                </Label>
                <select
                  id="branch-type"
                  value={newBranchType}
                  onChange={(e) => setNewBranchType(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {BUSINESS_MODULE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-muted-foreground">
                  Activer une branche d'un autre module ouvrira automatiquement le module correspondant.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="branch-phone" className="text-xs font-bold">
                  Téléphone
                </Label>
                <Input
                  id="branch-phone"
                  placeholder="+509 ..."
                  value={newBranchPhone}
                  onChange={(e) => setNewBranchPhone(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="branch-email" className="text-xs font-bold">
                  Email
                </Label>
                <Input
                  id="branch-email"
                  type="email"
                  placeholder="branche@exemple.com"
                  value={newBranchEmail}
                  onChange={(e) => setNewBranchEmail(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="branch-address" className="text-xs font-bold">
                  Adresse
                </Label>
                <Input
                  id="branch-address"
                  placeholder="Ville, quartier, rue..."
                  value={newBranchAddress}
                  onChange={(e) => setNewBranchAddress(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsBranchDialogOpen(false)}
                disabled={isCreatingBranch}
              >
                Annuler
              </Button>
              <Button
                type="button"
                onClick={handleCreateBranch}
                disabled={isCreatingBranch || !newBranchName.trim()}
                className="gap-2 font-bold"
              >
                {isCreatingBranch ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Créer la branche
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </StaggerContainer>
    </DashboardLayout>
  );
}
