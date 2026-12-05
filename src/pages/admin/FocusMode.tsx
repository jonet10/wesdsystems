import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { StaggerContainer, StaggerItem } from "@/components/animations/AnimatedContainers";
import { Eye, RefreshCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { supabase } from "@/lib/supabase";
import {
  PARTNER_STATUS_LABELS,
  PARTNER_STATUS_VARIANTS,
  type PartnerRow,
} from "./partners/types";

type FocusModeState = "all" | "selected" | "none";

/**
 * Tableau de bord "Mode Focus"
 * Permet à l'admin de ne voir que les entités sélectionnées,
 * en cachant les distractions pendant le travail analytique ou de révision.
 */
export default function SuperAdminFocusMode() {
  const [focusMode, setFocusMode] = useState<FocusModeState>("all");
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [partners, setPartners] = useState<PartnerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void initData();
  }, []);

  const initData = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data: partnerRows, error: loadError } = await supabase
        .from("partners")
        .select("*")
        .order("created_at", { ascending: false });

      if (loadError) throw loadError;
      setPartners((partnerRows as PartnerRow[]) || []);
    } catch (err) {
      console.error("[FocusMode] Erreur chargement partenaires :", err);
      setError("Impossible de charger les partenaires.");
    } finally {
      setLoading(false);
    }
  };

  const handleEntitySelect = (id: string) => {
    setSelectedEntityId(id);
    setFocusMode("selected");
  };

  const clearSelection = () => {
    setSelectedEntityId(null);
    setFocusMode("all");
  };

  if (loading) {
    return (
      <DashboardLayout role="super_admin" title="Mode Focus" subtitle="Chargement des entités...">
        <StaggerContainer>
          <StaggerItem>
            <div className="h-64 flex items-center justify-center text-muted-foreground">
              ⏳ Chargement des entités...
            </div>
          </StaggerItem>
        </StaggerContainer>
      </DashboardLayout>
    );
  }

  const filteredPartners =
    focusMode === "selected"
      ? partners.filter((p) => p.id === selectedEntityId)
      : partners;

  return (
    <DashboardLayout
      role="super_admin"
      title="Mode Focus"
      subtitle="Afficher uniquement les entités sélectionnées"
    >
      <StaggerContainer className="space-y-6">
        {error && (
          <StaggerItem>
            <div className="bg-destructive/10 border border-destructive rounded-xl p-4 text-sm">
              {error}
            </div>
          </StaggerItem>
        )}

        {/* Contrôles */}
        <StaggerItem>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Button
              variant={focusMode === "all" ? "default" : "secondary"}
              size="sm"
              onClick={() => setFocusMode("all")}
            >
              Tout afficher
            </Button>
            <Button
              variant={focusMode === "selected" ? "default" : "secondary"}
              size="sm"
              onClick={() => setFocusMode("selected")}
            >
              Mode focus
            </Button>
            <Button
              variant={focusMode === "none" ? "default" : "secondary"}
              size="sm"
              onClick={() => setFocusMode("none")}
            >
              Cacher tout
            </Button>
            <Button variant="outline" size="sm" onClick={clearSelection}>
              <X className="mr-1 h-3 w-3" /> Réinitialiser
            </Button>
          </div>
        </StaggerItem>

        {/* Liste des partenaires en mode focus */}
        <StaggerItem>
          {focusMode === "none" ? (
            <p className="text-muted-foreground text-sm">
              Aucune entité n'est visible en mode « Cacher tout ».
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Partenaire</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredPartners.map((p) => (
                    <TableRow
                      key={p.id}
                      className="border-b border-border last:border-0 hover:bg-muted/30 transition-colors"
                    >
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center text-primary font-bold">
                            {p.display_name?.charAt(0) || "—"}
                          </div>
                          <div className="flex flex-col">
                            <span className="font-medium text-sm">
                              {p.display_name || p.full_name || "—"}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {p.email || "—"}
                            </span>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={PARTNER_STATUS_VARIANTS[p.status] ?? "default"}>
                          {PARTNER_STATUS_LABELS[p.status] ?? p.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {p.partner_type || "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        {selectedEntityId === p.id ? (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8"
                            onClick={() => handleEntitySelect(p.id)}
                          >
                            <RefreshCcw className="mr-1 h-3 w-3" /> Actualiser
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8"
                            onClick={() => handleEntitySelect(p.id)}
                          >
                            <Eye className="mr-1 h-3 w-3" /> Sélectionner
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {filteredPartners.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="h-24 text-center text-muted-foreground text-sm"
                      >
                        {focusMode === "selected"
                          ? "Aucune entité correspondante sélectionnée"
                          : "Aucun partenaire trouvé"}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </StaggerItem>

        {/* Infos sur l'entité sélectionnée */}
        {selectedEntityId && (
          <StaggerItem>
            <div className="bg-card rounded-xl border border-border p-6 shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 rounded-lg bg-primary/10 text-primary">
                  <Eye className="h-5 w-5" />
                </div>
                <span className="font-semibold text-sm">Entité sélectionnée</span>
              </div>
              <p className="font-medium text-sm">{selectedEntityId}</p>
              <p className="text-xs text-muted-foreground">
                Cliquez sur une entité ci-dessus pour la sélectionner, ou réinitialisez pour tout
                réafficher.
              </p>
            </div>
          </StaggerItem>
        )}
      </StaggerContainer>
    </DashboardLayout>
  );
}
