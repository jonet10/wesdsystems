import { Outlet, Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AlertTriangle, Clock, PlusCircle, RefreshCw, ShieldAlert } from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/hooks/useAuth";
import { PartnerDataProvider, usePartnerData } from "./PartnerDataContext";

function PartnerLayoutInner() {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const { loading, error, partner, roles, isApproved, isSuspended, refresh } = usePartnerData();

  const activeRoles = roles.filter((r) => r.is_enabled).map((r) => r.role_type);
  const roleLabels: Record<string, string> = {
    referrer: "Apporteur",
    reseller: "Revendeur",
    manager: "Gestionnaire",
  };

  return (
    <DashboardLayout
      role="partner"
      title={t("partner.portalTitle", "Portail Partenaire")}
      subtitle={t("partner.portalSubtitle", "Apporteur d'affaires, Revendeur & Gestionnaire")}
      userName={partner?.display_name || profile?.full_name || "Partenaire"}
    >
      <div className="space-y-6">
        {/* Top partner status & quick action bar */}
        {partner && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card border border-border/60 rounded-xl p-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={isApproved ? "default" : isSuspended ? "destructive" : "secondary"}>
                {isApproved ? "Partenaire Actif" : isSuspended ? "Suspendu" : "En attente"}
              </Badge>
              {activeRoles.map((r) => (
                <Badge key={r} variant="outline" className="text-xs">
                  {roleLabels[r] || r}
                </Badge>
              ))}
              {partner.referral_code && (
                <span className="text-xs text-muted-foreground font-mono ml-1">
                  Code: <strong className="text-foreground">{partner.referral_code}</strong>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => void refresh()} disabled={loading} className="gap-1.5 text-xs">
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                Actualiser
              </Button>
              {isApproved && !isSuspended && (
                <Button asChild size="sm" className="gap-1.5 text-xs font-bold">
                  <Link to="/partner/businesses/new">
                    <PlusCircle className="h-3.5 w-3.5" />
                    {t("partner.createBusiness", "Créer une entreprise")}
                  </Link>
                </Button>
              )}
            </div>
          </div>
        )}

        {error && (
          <Card className="border-destructive/40 bg-destructive/5">
            <CardContent className="p-4 flex items-center gap-3 text-sm text-destructive">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <span>{error}</span>
            </CardContent>
          </Card>
        )}

        {!loading && !partner && (
          <Card className="border-amber-500/30 bg-amber-500/5">
            <CardContent className="p-6 space-y-2">
              <div className="flex items-center gap-2 font-bold text-amber-700 dark:text-amber-400">
                <Clock className="h-5 w-5" />
                {t("partner.pendingTitle", "Compte partenaire en attente de validation")}
              </div>
              <p className="text-sm text-muted-foreground">
                {t("partner.pendingDesc", "Votre dossier est en cours d'examen par l'administration WESD Systems.")}
              </p>
            </CardContent>
          </Card>
        )}

        {partner && partner.status === "pending" && (
          <Card className="border-amber-500/30 bg-amber-500/5">
            <CardContent className="p-4 flex items-center gap-3 text-sm">
              <Clock className="h-5 w-5 text-amber-600 shrink-0" />
              <div>
                <p className="font-semibold">{t("partner.pendingTitle", "Compte partenaire en attente de validation")}</p>
                <p className="text-xs text-muted-foreground">
                  {t("partner.pendingDesc", "Votre dossier est en cours d'examen par l'administration WESD Systems.")}
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {isSuspended && (
          <Card className="border-destructive/40 bg-destructive/10">
            <CardContent className="p-4 flex items-center gap-3 text-sm text-destructive">
              <ShieldAlert className="h-5 w-5 shrink-0" />
              <div>
                <p className="font-semibold">
                  {t("partner.suspendedBanner", "Compte suspendu : les nouvelles créations d'entreprises et demandes de retrait sont bloquées.")}
                </p>
                <p className="text-xs opacity-90">
                  Vos entreprises clientes existantes restent intactes et opérationnelles.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {partner && <Outlet />}
      </div>
    </DashboardLayout>
  );
}

export default function PartnerLayout() {
  return (
    <PartnerDataProvider>
      <PartnerLayoutInner />
    </PartnerDataProvider>
  );
}
