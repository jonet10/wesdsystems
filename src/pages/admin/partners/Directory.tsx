import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  MoreHorizontal,
  PauseCircle,
  Search,
  UserRound,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCurrency } from "@/contexts/CurrencyContext";
import { usePartnersData } from "./PartnersDataContext";
import { approvePartner, rejectPartner, suspendPartner } from "./partnerActions";
import {
  PARTNER_LEVEL_LABELS,
  PARTNER_STATUS_LABELS,
  PARTNER_STATUS_VARIANTS,
  formatDate,
  initials,
  isApprovedStatus,
} from "./types";

export default function PartnersDirectory() {
  const navigate = useNavigate();
  const { format } = useCurrency();
  const {
    loading,
    partners,
    tiers,
    programConfig,
    businessesByPartner,
    commissionsByPartner,
    walletByPartner,
    tierById,
    refresh,
  } = usePartnersData();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("all");
  const [tierFilter, setTierFilter] = useState("all");
  const [busyId, setBusyId] = useState<string | null>(null);

  const filteredPartners = useMemo(() => {
    const term = search.trim().toLowerCase();
    return partners.filter((partner) => {
      const textMatch =
        !term ||
        [
          partner.display_name,
          partner.full_name,
          partner.email,
          partner.company_name,
          partner.referral_code,
          partner.city,
          partner.region,
          partner.department,
          partner.country_name,
          partner.country_code,
        ]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(term));
      const statusMatch =
        statusFilter === "all" ||
        (statusFilter === "approved"
          ? isApprovedStatus(partner.status)
          : partner.status === statusFilter);
      const levelMatch = levelFilter === "all" || partner.partner_level === levelFilter;
      const tierMatch = tierFilter === "all" || partner.partner_tier_id === tierFilter;
      return textMatch && statusMatch && levelMatch && tierMatch;
    });
  }, [levelFilter, partners, search, statusFilter, tierFilter]);

  const runStatusAction = async (
    partnerId: string,
    action: () => Promise<void>,
    successMessage: string
  ) => {
    setBusyId(partnerId);
    try {
      await action();
      toast.success(successMessage);
      await refresh();
    } catch (error: any) {
      toast.error(error?.message || "Impossible de mettre à jour le partenaire.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Rechercher un partenaire, un code…"
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Statut" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les statuts</SelectItem>
                <SelectItem value="pending">En attente</SelectItem>
                <SelectItem value="approved">Approuvés</SelectItem>
                <SelectItem value="suspended">Suspendus</SelectItem>
                <SelectItem value="rejected">Refusés</SelectItem>
              </SelectContent>
            </Select>
            <Select value={levelFilter} onValueChange={setLevelFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Niveau" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les niveaux</SelectItem>
                <SelectItem value="affiliate">Affilié</SelectItem>
                <SelectItem value="reseller">Revendeur</SelectItem>
                <SelectItem value="agency">Agence</SelectItem>
              </SelectContent>
            </Select>
            <Select value={tierFilter} onValueChange={setTierFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Palier" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les paliers</SelectItem>
                {tiers.map((tier) => (
                  <SelectItem key={tier.id} value={tier.id}>
                    {tier.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Partenaire</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Niveau / palier</TableHead>
                  <TableHead className="text-right">Clients</TableHead>
                  <TableHead className="text-right">Commissions</TableHead>
                  <TableHead className="text-right">Solde</TableHead>
                  <TableHead>Inscrit le</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPartners.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="h-24 text-center text-muted-foreground">
                      {loading ? "Chargement…" : "Aucun partenaire ne correspond aux filtres."}
                    </TableCell>
                  </TableRow>
                )}
                {filteredPartners.map((partner) => {
                  const wallet = walletByPartner.get(partner.id);
                  const commissionTotal = (commissionsByPartner.get(partner.id) || [])
                    .filter((commission) => commission.status !== "reversed")
                    .reduce((sum, commission) => sum + commission.amount, 0);
                  const isApproved = isApprovedStatus(partner.status);

                  return (
                    <TableRow key={partner.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                            {initials(partner.display_name)}
                          </span>
                          <div>
                            <div className="font-medium">{partner.display_name}</div>
                            <div className="text-xs text-muted-foreground">
                              {partner.company_name || partner.email || "—"}
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              Code : {partner.referral_code}
                              {partner.country_name ? ` · ${partner.country_name}` : ""}
                            </div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={PARTNER_STATUS_VARIANTS[partner.status]}>
                          {PARTNER_STATUS_LABELS[partner.status]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          <Badge variant="outline">
                            {PARTNER_LEVEL_LABELS[partner.partner_level]}
                          </Badge>
                          <div className="text-xs text-muted-foreground">
                            {partner.partner_tier_id
                              ? tierById.get(partner.partner_tier_id)?.name || "—"
                              : "Sans palier"}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        {businessesByPartner.get(partner.id)?.length || 0}
                      </TableCell>
                      <TableCell className="text-right">{format(commissionTotal)}</TableCell>
                      <TableCell className="text-right">
                        {format(wallet?.available_balance || 0)}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(partner.created_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              disabled={busyId === partner.id}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-52">
                            <DropdownMenuLabel>Actions</DropdownMenuLabel>
                            <DropdownMenuItem
                              onClick={() => navigate(`/admin/partners/directory/${partner.id}`)}
                            >
                              <UserRound className="mr-2 h-4 w-4" /> Voir la fiche
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            {!isApproved && (
                              <DropdownMenuItem
                                onClick={() =>
                                  void runStatusAction(
                                    partner.id,
                                    () =>
                                      approvePartner(
                                        partner.id,
                                        partner.partner_tier_id ||
                                          programConfig.defaultTierId ||
                                          null
                                      ),
                                    "Partenaire approuvé."
                                  )
                                }
                              >
                                <CheckCircle2 className="mr-2 h-4 w-4" /> Approuver
                              </DropdownMenuItem>
                            )}
                            {isApproved && (
                              <DropdownMenuItem
                                onClick={() =>
                                  void runStatusAction(
                                    partner.id,
                                    () => suspendPartner(partner.id),
                                    "Partenaire suspendu."
                                  )
                                }
                              >
                                <PauseCircle className="mr-2 h-4 w-4" /> Suspendre
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() =>
                                void runStatusAction(
                                  partner.id,
                                  () => rejectPartner(partner.id, null),
                                  "Partenaire refusé."
                                )
                              }
                            >
                              <XCircle className="mr-2 h-4 w-4" /> Refuser
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Les statuts « Approuvé » et « Actif » sont équivalents. Le code de parrainage est généré
        automatiquement lors de l'approbation.{" "}
        <Link to="/admin/partners/applications" className="underline">
          Voir les demandes en attente
        </Link>
        .
      </p>
    </div>
  );
}
