import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Logo } from "@/components/brand/Logo";
import { FadeUp } from "@/components/animations/AnimatedContainers";
import { Eye, EyeOff, Mail, Lock, User, Building2, ArrowRight, Check, Store } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { glowupStore } from "@/lib/store";
import { getModuleRoute } from "@/lib/modules";
import { supabase } from "@/lib/supabase";

const planFeatures = {
  basic: ["1 business actif", "Jusqu'à 3 employés", "Caisse POS standard", "Support client standard"],
  pro: ["2 business actifs", "Jusqu'à 10 employés", "Statistiques avancées", "SMS alertes automatique"],
  premium: ["Business illimités", "Employés illimités", "Inventaire & Tables avancés", "Support VIP 24/7"],
};

export default function Register() {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    businessName: "",
    businessType: "salon",
    plan: "pro",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [needsEmailConfirmation, setNeedsEmailConfirmation] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [invitation, setInvitation] = useState<{
    business_id: string;
    business_name: string;
    business_type: string;
    owner_name: string;
    owner_email: string;
  } | null>(null);
  const [invitationError, setInvitationError] = useState("");
  const [checkingInvitation, setCheckingInvitation] = useState(
    () => Boolean(new URLSearchParams(window.location.search).get("invite")?.trim())
  );
  const navigate = useNavigate();
  const location = useLocation();
  const { toast } = useToast();
  const searchParams = new URLSearchParams(location.search);
  const referralCode = searchParams.get("ref")?.trim() || "";
  const invitationToken = searchParams.get("invite")?.trim() || "";
  const linkEmail = searchParams.get("email")?.trim() || "";

  const updateField = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  // Lien généré par le portail partenaire : récupérer les informations du tenant
  // existant et empêcher la création d'un doublon lors de l'inscription.
  useEffect(() => {
    if (!invitationToken) return;
    let cancelled = false;

    const loadInvitation = async () => {
      setCheckingInvitation(true);
      const { data, error } = await supabase.rpc("get_business_owner_invitation", {
        p_token: invitationToken,
      });

      if (cancelled) return;
      setCheckingInvitation(false);

      if (error || !data) {
        const message = error?.message || "Ce lien d'invitation est invalide ou a expiré.";
        setInvitationError(message);
        toast({ title: "Invitation invalide", description: message, variant: "destructive" });
        return;
      }

      const info = data as unknown as {
        business_id: string;
        business_name: string;
        business_type: string;
        owner_name: string;
        owner_email: string;
      };
      setInvitation(info);
      setFormData(prev => ({
        ...prev,
        name: prev.name || info.owner_name || "",
        email: prev.email || linkEmail || info.owner_email || "",
        businessName: info.business_name || prev.businessName,
        businessType: info.business_type || prev.businessType,
      }));
    };

    void loadInvitation();
    return () => {
      cancelled = true;
    };
    // linkEmail comes from the same URL and does not change during the mount.
  }, [invitationToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (invitationToken && (checkingInvitation || invitationError || !invitation)) {
      toast({
        title: "Invitation en cours de vérification",
        description: invitationError || "Veuillez patienter pendant la vérification du lien.",
        variant: "destructive",
      });
      return;
    }

    if (step === 1) {
      setStep(2);
      return;
    }

    setIsLoading(true);

    try {
      // Vérifier si l'email est déjà inscrit
      const email = formData.email.trim().toLowerCase();
      if (!email) {
        toast({ title: "Email requis", description: "Veuillez entrer une adresse email.", variant: "destructive" });
        setIsLoading(false);
        return;
      }

      const { data: existingEmails, error: checkError } = await supabase
        .rpc('check_email_exists', { p_email: email });

      if (checkError) {
        console.warn('[REGISTER] check_email_exists RPC indisponible, tentative directe:', checkError.message);
      } else if (existingEmails === true) {
        setIsLoading(false);
        toast({
          title: "Email déjà inscrit",
          description: "Cet email est déjà utilisé. Connectez-vous ou utilisez un autre email.",
          variant: "destructive",
        });
        return;
      }

      const { data, error } = await supabase.auth.signUp({
        email: formData.email,
        password: formData.password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/login`,
          data: {
            full_name: formData.name,
            business_name: formData.businessName,
            business_type: formData.businessType,
            plan: formData.plan,
            partner_referral_code: referralCode || undefined,
            owner_invitation_token: invitationToken || undefined,
          }
        }
      });

      if (error) throw error;

      // Send welcome email via Edge Function (non-blocking for signup flow)
      try {
        const { error: mailError } = await supabase.functions.invoke("send-confirmation-email", {
          body: {
            to: formData.email,
            full_name: formData.name,
            business_name: formData.businessName,
            email_type: "welcome",
          },
        });
        if (mailError) {
          console.warn("Email welcome non envoyé:", mailError.message);
          toast({
            title: "Compte créé, email secondaire non envoyé",
            description: "Votre compte est bien créé. Vérifiez tout de même l'email de confirmation Supabase.",
          });
        }
      } catch (mailInvokeError) {
        console.warn("Erreur invoke send-confirmation-email:", mailInvokeError);
      }

      // If email confirmation is enabled, Supabase returns no session immediately.
      if (!data.session) {
        toast({
          title: "Confirmez votre email",
          description: "Nous avons envoyé un lien de confirmation. Vérifiez votre boîte mail pour activer votre compte.",
        });
        navigate("/auth/login");
      } else {
        if (referralCode && data.user) {
          const { error: profileError } = await supabase
            .from("profiles")
            .update({ partner_referral_code: referralCode })
            .eq("id", data.user.id);

          if (profileError) {
            console.warn("Impossible de synchroniser le code partenaire:", profileError.message);
          }
        }

        // Save their chosen business type in the global store!
        glowupStore.setActiveBusiness(formData.businessType as any);
        const dest = getModuleRoute(formData.businessType) || "/salon";
        console.log("[REGISTER] module=%s plan=%s redirect=%s", formData.businessType, formData.plan, dest);
        navigate(dest);
        toast({
          title: "Compte créé avec succès !",
          description: "Bienvenue sur Wesd Systems. Votre essai de 7 jours commence maintenant.",
        });
      }
    } catch (error: any) {
      const msg = String(error?.message || "").toLowerCase();
      const isRateLimited =
        error?.status === 429 ||
        error?.code === 429 ||
        msg.includes("rate limit") ||
        msg.includes("too many");
      const isAlreadyRegistered =
        msg.includes("already registered") ||
        msg.includes("already exist") ||
        msg.includes("utilisateur existe");

      toast({
        title: isAlreadyRegistered ? "Email déjà inscrit" : "Erreur lors de l'inscription",
        description: isAlreadyRegistered
          ? "Cet email est déjà utilisé. Connectez-vous avec votre mot de passe."
          : isRateLimited
          ? "Trop de tentatives d'inscription en peu de temps. Attendez quelques minutes, puis réessayez avec le même email."
          : error.message || "Une erreur est survenue.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex text-foreground">
      {/* Left side - Form */}
      <div className="flex-1 flex items-center justify-center p-8 bg-muted/20">
        <FadeUp key={step} className="w-full max-w-md">
          <div className="bg-card rounded-2xl shadow-elevated border border-border p-8">
            <div className="text-center mb-8">
              <Link to="/" className="inline-block">
                <Logo size="lg" />
              </Link>
              <h1 className="text-2xl font-bold font-sans mt-6 mb-2 tracking-tight">
                {step === 1 ? "Créer un compte" : "Votre commerce"}
              </h1>
              <p className="text-muted-foreground text-sm">
                {step === 1 ? "Essai gratuit pendant 7 jours" : "Dernière étape pour démarrer"}
              </p>
            </div>

            {invitationToken && (
              <div className="mb-6 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
                {invitation ? (
                  <>
                    <p className="font-semibold">Invitation pour « {invitation.business_name} »</p>
                    <p className="text-muted-foreground mt-1">
                      Votre compte sera rattaché à l'entreprise créée par le partenaire. Le secteur et le plan sont déjà configurés.
                    </p>
                  </>
                ) : (
                  <p className="text-muted-foreground">
                    {invitationError || "Vérification du lien d'invitation en cours..."}
                  </p>
                )}
              </div>
            )}

            {/* Progress indicator */}
            <div className="flex items-center gap-2 mb-8">
              <div className={`flex-1 h-1 rounded-full ${step >= 1 ? "bg-primary" : "bg-muted"}`} />
              <div className={`flex-1 h-1 rounded-full ${step >= 2 ? "bg-primary" : "bg-muted"}`} />
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              {needsEmailConfirmation && (
                <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm">
                  <p className="font-semibold text-foreground">Vérifiez votre adresse email</p>
                  <p className="text-muted-foreground mt-1">
                    Un lien de confirmation a été envoyé à <strong>{registeredEmail}</strong>.
                    Ouvrez votre boîte mail puis cliquez sur le lien pour activer votre compte.
                  </p>
                </div>
              )}

              {step === 1 && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="name">Nom complet</Label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                      <Input
                        id="name"
                        type="text"
                        placeholder="Jean Dupont"
                        value={formData.name}
                        onChange={(e) => updateField("name", e.target.value)}
                        className="pl-10"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email">Email professionnel</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                      <Input
                        id="email"
                        type="email"
                        placeholder="votre@entreprise.com"
                        value={formData.email}
                        onChange={(e) => updateField("email", e.target.value)}
                        className="pl-10"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="password">Mot de passe</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                      <Input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        placeholder="Minimum 8 caractères"
                        value={formData.password}
                        onChange={(e) => updateField("password", e.target.value)}
                        className="pl-10 pr-10"
                        minLength={8}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                      </button>
                    </div>
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="businessName">Nom de votre commerce</Label>
                    <div className="relative">
                      <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                      <Input
                        id="businessName"
                        type="text"
                        placeholder="Mon Établissement"
                        value={formData.businessName}
                        onChange={(e) => updateField("businessName", e.target.value)}
                        className="pl-10"
                        disabled={Boolean(invitation)}
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="businessType">Secteur d'activité</Label>
                    <div className="relative">
                      <Store className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                      <select
                        id="businessType"
                        value={formData.businessType}
                        onChange={(e) => updateField("businessType", e.target.value)}
                        className="flex h-10 w-full rounded-md border border-input bg-background pl-10 pr-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                        disabled={Boolean(invitation)}
                        required
                      >
                        <option value="salon">💇‍♀️ Salon de beauté & Barber Shop</option>
                        <option value="pharmacie">💊 Pharmacie & Santé</option>
                        <option value="restaurant">🍹 Bar, Resto & Hôtel</option>
                        <option value="market">🛒 Provision & Supermarché</option>
                        <option value="boutique">🛍️ Boutique Générale / Habillement</option>
                        <option value="auto_parts">🔧 Pièces Auto & Mécanique</option>
                        <option value="stationery">📦 Papeterie & Librairie</option>
                        <option value="school">🏫 École & Collège</option>
                      </select>
                    </div>
                  </div>

                  {!invitation && (
                  <div className="space-y-3">
                    <Label>Choisissez votre plan</Label>
                    <div className="space-y-3">
                      {(["basic", "pro", "premium"] as const).map((plan) => (
                        <button
                          key={plan}
                          type="button"
                          onClick={() => updateField("plan", plan)}
                          className={`w-full p-4 rounded-xl border text-left transition-all ${
                            formData.plan === plan
                              ? "border-primary bg-primary/5 shadow-sm"
                              : "border-border hover:border-primary/50"
                          }`}
                        >
                          <div className="flex items-center justify-between mb-2">
                            <span className="font-semibold capitalize text-sm">{plan === "basic" ? "Start-up" : plan === "pro" ? "Professionnel" : "Entreprise"}</span>
                            {plan === "pro" && (
                              <span className="text-[10px] font-bold px-2 py-0.5 bg-primary text-primary-foreground rounded-full uppercase tracking-wider">
                                Recommandé
                              </span>
                            )}
                          </div>
                          <ul className="space-y-1">
                            {planFeatures[plan].map((feature, i) => (
                              <li key={i} className="text-xs text-muted-foreground flex items-center gap-2">
                                <Check className="h-3 w-3 text-success flex-shrink-0" />
                                {feature}
                              </li>
                            ))}
                          </ul>
                        </button>
                      ))}
                    </div>
                  </div>
                  )}
                </>
              )}

              <Button type="submit" variant="hero" className="w-full shadow-md" size="lg" disabled={isLoading || checkingInvitation || Boolean(invitationToken && !invitation)}>
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                ) : (
                  <>
                    {step === 1 ? "Continuer" : "Créer mon compte"}
                    <ArrowRight className="h-5 w-5 ml-2" />
                  </>
                )}
              </Button>

              {step === 2 && (
                <Button
                  type="button"
                  variant="ghost"
                  className="w-full text-foreground hover:bg-muted"
                  onClick={() => setStep(1)}
                >
                  Retour
                </Button>
              )}
            </form>

            <div className="mt-6 text-center text-sm">
              <p className="text-muted-foreground">
                Déjà un compte ?{" "}
                <Link to="/auth/login" className="text-primary font-bold hover:underline">
                  Se connecter
                </Link>
              </p>
              <p className="text-muted-foreground mt-2">
                Vous voulez rejoindre le programme partenaire ?{" "}
                <Link to="/become-partner" className="text-primary font-bold hover:underline">
                  Devenir partenaire
                </Link>
              </p>
            </div>

            <p className="text-[10px] text-muted-foreground text-center mt-6 leading-relaxed">
              En créant un compte, vous acceptez nos{" "}
              <a href="#" className="underline hover:text-foreground">Conditions d'utilisation</a>
              {" "}et notre{" "}
              <a href="#" className="underline hover:text-foreground">Politique de confidentialité</a>.
            </p>
          </div>
        </FadeUp>
      </div>

      {/* Right side - Decorative */}
      <div className="hidden lg:flex flex-1 items-center justify-center p-8 relative overflow-hidden bg-foreground">
        <div className="absolute inset-0 opacity-10 bg-[linear-gradient(to_right,#808080_1px,transparent_1px),linear-gradient(to_bottom,#808080_1px,transparent_1px)] bg-[size:30px_30px]" />
        <div className="absolute inset-0 gradient-primary opacity-90" />
        <div className="relative z-10 text-center text-primary-foreground max-w-lg">
          <h2 className="text-4xl font-bold font-sans tracking-tight mb-6 text-white">
            7 jours d'essai gratuit
          </h2>
          <p className="text-lg opacity-85 mb-8 text-muted/20">
            Aucune carte bancaire requise. Configurez votre commerce en Gourdes ou Dollars.
          </p>
          <ul className="space-y-4 text-left">
            {["Configuration en 5 minutes", "Importation assistée de vos produits", "Support dédié localisé en Haïti"].map((item, i) => (
              <li key={i} className="flex items-center gap-3 text-base font-semibold">
                <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
                  <Check className="h-4 w-4" />
                </div>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <div className="absolute -bottom-1/4 -right-1/4 w-1/2 h-1/2 bg-white/10 rounded-full blur-3xl" />
        <div className="absolute -top-1/4 -left-1/4 w-1/2 h-1/2 bg-white/10 rounded-full blur-3xl" />
      </div>
    </div>
  );
}
