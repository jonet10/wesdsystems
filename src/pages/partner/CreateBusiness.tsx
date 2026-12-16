import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Building2, CheckCircle2, Copy, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { BUSINESS_MODULE_OPTIONS } from "@/lib/modules";
import { COUNTRIES } from "@/lib/countries";
import { partnerPortalService } from "@/modules/partner/services/partnerPortalService";
import { planNameLabel } from "@/modules/partner/labels";
import { usePartnerData } from "./PartnerDataContext";
import { toast } from "sonner";

const createBusinessSchema = z.object({
  business_name: z.string().min(2, "Le nom de l'entreprise est requis"),
  owner_name: z.string().min(2, "Le nom du propriétaire est requis"),
  owner_email: z.string().email("Adresse email propriétaire invalide"),
  phone: z.string().min(6, "Numéro de téléphone requis"),
  address: z.string().optional(),
  country_code: z.string().min(2, "Le pays est requis"),
  business_type: z.string().min(2, "Le type d'activité est requis"),
  currency_code: z.enum(["HTG", "USD"]),
  language_code: z.enum(["fr", "ht", "en", "es"]),
  plan_id: z.string().min(1, "Sélectionnez un plan"),
  notes: z.string().optional(),
});

type CreateBusinessForm = z.infer<typeof createBusinessSchema>;

export default function PartnerCreateBusiness() {
  const navigate = useNavigate();
  const { plans, isApproved, isSuspended, refresh } = usePartnerData();
  const [submitting, setSubmitting] = useState(false);
  const [createdResult, setCreatedResult] = useState<{
    business_id: string;
    invitation_token?: string;
    owner_email: string;
    business_name: string;
  } | null>(null);

  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `biz-${Date.now()}`
  );

  const form = useForm<CreateBusinessForm>({
    resolver: zodResolver(createBusinessSchema),
    defaultValues: {
      business_name: "",
      owner_name: "",
      owner_email: "",
      phone: "+509 ",
      address: "",
      country_code: "HT",
      business_type: "restaurant",
      currency_code: "HTG",
      language_code: "fr",
      plan_id: plans[0]?.id || "",
      notes: "",
    },
  });

  // Plans load asynchronously with the partner context. Keep the select and the
  // submitted value in sync once the real catalogue arrives.
  useEffect(() => {
    if (plans.length === 0) return;
    const current = form.getValues("plan_id");
    if (!plans.some((plan) => plan.id === current)) {
      form.setValue("plan_id", plans[0].id, { shouldValidate: true });
    }
  }, [plans, form]);

  const onSubmit = form.handleSubmit(async (values) => {
    if (!isApproved || isSuspended) {
      toast.error("Votre compte partenaire n'est pas autorisé à créer une entreprise.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await partnerPortalService.createClientBusiness({
        ...values,
        idempotency_key: idempotencyKey,
      });

      toast.success("Entreprise cliente créée avec succès !");
      await refresh();
      setCreatedResult({
        business_id: res.business_id,
        invitation_token: res.invitation_token,
        owner_email: values.owner_email,
        business_name: values.business_name,
      });
    } catch (err: any) {
      toast.error(err?.message || "Impossible de créer l'entreprise.");
    } finally {
      setSubmitting(false);
    }
  });

  if (createdResult) {
    const inviteUrl = `${window.location.origin}/register?invite=${createdResult.invitation_token || ""}&email=${encodeURIComponent(createdResult.owner_email)}`;

    return (
      <Card className="max-w-2xl border-emerald-500/30 bg-emerald-500/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="h-5 w-5" />
            Entreprise « {createdResult.business_name} » créée !
          </CardTitle>
          <CardDescription>
            Le tenant indépendant a été créé et rattaché à votre portefeuille. Transmettez le lien ci-dessous au propriétaire : il définira son propre mot de passe lors de l'activation. Aucun mot de passe n'a été généré ni partagé.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-4 rounded-xl bg-background border space-y-2">
            <Label className="text-xs font-bold">
              Lien d'invitation à transmettre au propriétaire ({createdResult.owner_email}) :
            </Label>
            <div className="flex gap-2">
              <Input readOnly value={inviteUrl} className="text-xs font-mono" />
              <Button
                variant="outline"
                size="icon"
                onClick={() => {
                  void navigator.clipboard.writeText(inviteUrl);
                  toast.success("Lien d'invitation copié.");
                }}
              >
                <Copy className="h-4 w-4" />
              </Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Copiez ce lien et transmettez-le au propriétaire. Aucun email n'est envoyé automatiquement. Il définira son propre mot de passe lors de l'activation et pourra vous accorder l'autorisation de gestion.
            </p>
          </div>

          <div className="flex gap-2">
            <Button onClick={() => navigate(`/partner/businesses/${createdResult.business_id}`)}>
              Ouvrir la fiche entreprise
            </Button>
            <Button variant="outline" onClick={() => navigate("/partner/businesses")}>
              Retour à Mes entreprises
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="max-w-3xl space-y-4">
      <Button asChild variant="ghost" size="sm" className="gap-1.5">
        <Link to="/partner/businesses">
          <ArrowLeft className="h-4 w-4" /> Retour aux entreprises
        </Link>
      </Button>

      <Card className="border-border/60 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            Créer une entreprise cliente
          </CardTitle>
          <CardDescription>
            Créez un tenant WESD Systems indépendant et générez un lien d'invitation sécurisé à transmettre au propriétaire.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Nom de l'entreprise *</Label>
                <Input placeholder="Ex: Le Relais Bar & Hôtel" {...form.register("business_name")} />
                {form.formState.errors.business_name && (
                  <p className="text-xs text-destructive">{form.formState.errors.business_name.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Type d'activité *</Label>
                <select
                  {...form.register("business_type")}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {BUSINESS_MODULE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {form.formState.errors.business_type && (
                  <p className="text-xs text-destructive">{form.formState.errors.business_type.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Nom du propriétaire *</Label>
                <Input placeholder="Ex: Jean-Baptiste Pierre" {...form.register("owner_name")} />
                {form.formState.errors.owner_name && (
                  <p className="text-xs text-destructive">{form.formState.errors.owner_name.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>E-mail du propriétaire *</Label>
                <Input type="email" placeholder="proprietaire@entreprise.com" {...form.register("owner_email")} />
                {form.formState.errors.owner_email && (
                  <p className="text-xs text-destructive">{form.formState.errors.owner_email.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label>Téléphone *</Label>
                <Input placeholder="+509 37 00 00 00" {...form.register("phone")} />
                {form.formState.errors.phone && (
                  <p className="text-xs text-destructive">{form.formState.errors.phone.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Pays *</Label>
                <select
                  {...form.register("country_code")}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.name} ({c.code})
                    </option>
                  ))}
                </select>
                {form.formState.errors.country_code && (
                  <p className="text-xs text-destructive">{form.formState.errors.country_code.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Adresse</Label>
                <Input placeholder="Ville, Rue..." {...form.register("address")} />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label>Devise principale *</Label>
                <select
                  {...form.register("currency_code")}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="HTG">HTG (Gourde haïtienne)</option>
                  <option value="USD">USD (Dollar américain)</option>
                </select>
                {form.formState.errors.currency_code && (
                  <p className="text-xs text-destructive">{form.formState.errors.currency_code.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Langue par défaut *</Label>
                <select
                  {...form.register("language_code")}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="fr">Français</option>
                  <option value="ht">Kreyòl Ayisyen</option>
                  <option value="en">English</option>
                  <option value="es">Español</option>
                </select>
                {form.formState.errors.language_code && (
                  <p className="text-xs text-destructive">{form.formState.errors.language_code.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Plan d'abonnement *</Label>
                <select
                  {...form.register("plan_id")}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      {planNameLabel(p.name)} ({p.monthly_price} HTG/mois)
                    </option>
                  ))}
                  {plans.length === 0 && <option value="">Chargement des plans...</option>}
                </select>
                {form.formState.errors.plan_id && (
                  <p className="text-xs text-destructive">{form.formState.errors.plan_id.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Informations complémentaires</Label>
              <Textarea rows={3} placeholder="Besoins spécifiques, nombre de succursales..." {...form.register("notes")} />
            </div>

            <div className="p-3 rounded-xl bg-primary/5 border border-primary/20 text-xs flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
              <span>
                Sécurité : le propriétaire activera son compte avec le lien que vous lui transmettrez. Le partenaire n'obtient jamais automatiquement les droits de super administrateur de l'entreprise.
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => navigate("/partner/businesses")}>
                Annuler
              </Button>
              <Button type="submit" disabled={submitting || !isApproved || isSuspended || plans.length === 0} className="font-bold">
                {submitting ? "Création en cours..." : "Créer l'entreprise & Générer l'invitation"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
