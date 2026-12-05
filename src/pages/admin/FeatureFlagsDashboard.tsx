import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { StaggerContainer, StaggerItem } from "@/components/animations/AnimatedContainers";
import { CheckCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useTranslation } from "react-i18next";
import { supabase } from "@/lib/supabase";

type FeatureKey =
  | "partner_program_enabled"
  | "partner_auto_approve"
  | "bar_resto_hotel_module"
  | "pharmacy_module"
  | "pwa_enabled";

interface FeatureFlagsState {
  partner_program_enabled: boolean;
  partner_auto_approve: boolean;
  bar_resto_hotel_module: boolean;
  pharmacy_module: boolean;
  pwa_enabled: boolean;
}

const DEFAULT_FLAGS: FeatureFlagsState = {
  partner_program_enabled: true,
  partner_auto_approve: false,
  bar_resto_hotel_module: true,
  pharmacy_module: true,
  pwa_enabled: true,
};

const FEATURE_LABELS: Record<FeatureKey, string> = {
  partner_program_enabled: "Partenaire Program",
  partner_auto_approve: "Auto Approuver",
  bar_resto_hotel_module: "Bar & Hôtel",
  pharmacy_module: "Pharmacie",
  pwa_enabled: "PWA",
};

const FEATURE_DESCRIPTIONS: Record<FeatureKey, string> = {
  partner_program_enabled: "Active le programme de partenariats",
  partner_auto_approve: "Approbation automatique des partenariats",
  bar_resto_hotel_module: "Module Bar & Hôtel complet",
  pharmacy_module: "Module Pharmacie complet",
  pwa_enabled: "Application Progressive Web App",
};

export default function FeatureFlagsDashboard() {
  const { t } = useTranslation();

  const [flags, setFlags] = useState<FeatureFlagsState>(DEFAULT_FLAGS);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadFlags();
  }, []);

  const loadFlags = async () => {
    try {
      const { data: config, error: loadError } = await supabase
        .from("app_config")
        .select("key, value")
        .in("key", Object.keys(DEFAULT_FLAGS));

      if (loadError) throw loadError;

      const flagsMap: FeatureFlagsState = { ...DEFAULT_FLAGS };

      config?.forEach((row: any) => {
        if (row.key in flagsMap) {
          flagsMap[row.key as FeatureKey] = row.value === "true";
        }
      });

      setFlags(flagsMap);
    } catch (err: any) {
      console.error("[FeatureFlags] Erreur chargement :", err);
      setError("Impossible de charger les drapeaux de fonctionnalité.");
    }
  };

  const toggleFeature = async (key: FeatureKey) => {
    setSaving(true);
    setError(null);

    try {
      const { error: upsertError } = await supabase.from("app_config").upsert(
        {
          key,
          value: flags[key] ? "false" : "true",
          description: t(`feature.${key}`),
        },
        { onConflict: "key" }
      );

      if (upsertError) throw upsertError;

      const { data: updated, error: readError } = await supabase
        .from("app_config")
        .select("value")
        .eq("key", key)
        .single();

      if (readError) throw readError;

      if (updated?.value !== undefined) {
        setFlags((prev) => ({ ...prev, [key]: updated.value === "true" }));
      }
    } catch (err: any) {
      console.error("[FeatureFlags] Erreur sauvegarde :", err);
      setError(err?.message || "Échec de la mise à jour.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout
      role="super_admin"
      title="Feature Flags"
      subtitle="Activation/désactivation à distance des fonctionnalités"
    >
      <StaggerContainer className="space-y-6">
        {/* Alertes */}
        {error && (
          <StaggerItem>
            <div className="bg-destructive/10 border border-destructive rounded-xl p-4">
              <Badge variant="destructive" className="text-sm me-2">
                ⚠️
              </Badge>
              <span>{error}</span>
            </div>
          </StaggerItem>
        )}

        {/* Grid de drapeaux */}
        <StaggerItem>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {(Object.entries(flags) as [FeatureKey, boolean][]).map(([key, enabled]) => {
              const badgeVariant = enabled ? "default" : "outline";

              return (
                <div key={key} className="bg-card rounded-xl border border-border p-5">
                  <div className="flex items-start gap-3">
                    <div
                      className={`p-2 rounded-lg ${
                        enabled ? "bg-success/10 text-success" : "bg-warning/10 text-warning"
                      }`}
                    >
                      <CheckCircle className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="font-medium">{FEATURE_LABELS[key]}</h4>
                      <p className="text-xs text-muted-foreground">{FEATURE_DESCRIPTIONS[key]}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex justify-between">
                    <Badge variant={badgeVariant} className="text-sm">
                      {enabled ? "Actif" : "Désactivé"}
                    </Badge>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={saving}
                      onClick={() => toggleFeature(key)}
                    >
                      {enabled ? "Désactiver" : "Activer"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </StaggerItem>

        {/* Statut de sauvegarde */}
        {saving && (
          <StaggerItem>
            <div className="bg-primary/10 border border-primary rounded-xl p-4 flex items-center">
              <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Enregistrement en cours...
            </div>
          </StaggerItem>
        )}

        {/* Note */}
        <StaggerItem>
          <div className="bg-muted/50 rounded-xl p-4 text-sm text-muted-foreground">
            <p>Les changements prennent effet immédiatement au prochain chargement de l'application.</p>
            <p className="mt-1">Modifications via la table Supabase <code>app_config</code>.</p>
          </div>
        </StaggerItem>
      </StaggerContainer>
    </DashboardLayout>
  );
}
