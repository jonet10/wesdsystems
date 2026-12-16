import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Building2, Eye, PlusCircle, Search, ShieldCheck, ShieldOff } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getModuleLabel } from "@/lib/modules";
import {
  accessStatusLabel,
  businessStatusLabel,
  planNameLabel,
  subscriptionStatusLabel,
} from "@/modules/partner/labels";
import { usePartnerData } from "./PartnerDataContext";

export default function PartnerBusinesses() {
  const { t } = useTranslation();
  const { businesses, subscriptions, plans, isApproved, isSuspended } = usePartnerData();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [planFilter, setPlanFilter] = useState("all");

  const planNameById = useMemo(() => {
    const map = new Map<string, string>();
    plans.forEach((p) => map.set(p.id, planNameLabel(p.name)));
    return map;
  }, [plans]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return businesses.filter((b) => {
      const sub = subscriptions.find((s) => s.business_id === b.id);
      const matchText =
        !q ||
        [b.name, b.owner_name, b.owner, b.owner_email, b.business_type]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      const matchStatus = statusFilter === "all" || (b.status || "active") === statusFilter;
      const matchPlan = planFilter === "all" || sub?.plan_id === planFilter || b.plan_id === planFilter;
      return matchText && matchStatus && matchPlan;
    });
  }, [businesses, subscriptions, search, statusFilter, planFilter]);

  const accessBadge = (status?: string) => {
    switch (status) {
      case "authorized":
        return (
          <Badge className="bg-emerald-600 text-[10px] gap-1">
            <ShieldCheck className="h-3 w-3" /> {t("partner.authorized", "Autorisé")}
          </Badge>
        );
      case "pending_approval":
        return (
          <Badge variant="secondary" className="text-[10px]">
            {t("partner.pendingApproval", "En attente d'autorisation")}
          </Badge>
        );
      case "revoked":
        return (
          <Badge variant="destructive" className="text-[10px] gap-1">
            <ShieldOff className="h-3 w-3" /> {t("partner.revoked", "Révoqué")}
          </Badge>
        );
      default:
        return (
          <Badge variant="outline" className="text-[10px]">
            {t("partner.none", "Parrainage seul")}
          </Badge>
        );
    }
  };

  return (
    <div className="space-y-4">
      <Card className="border-border/60">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <CardTitle className="text-base font-bold flex items-center gap-2">
            <Building2 className="h-5 w-5 text-primary" />
            {t("partner.myBusinesses", "Mes entreprises")} ({filtered.length})
          </CardTitle>
          {isApproved && !isSuspended && (
            <Button asChild size="sm" className="gap-1.5 font-bold">
              <Link to="/partner/businesses/new">
                <PlusCircle className="h-4 w-4" />
                {t("partner.createBusiness", "Créer une entreprise")}
              </Link>
            </Button>
          )}
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Entreprise, propriétaire, email..."
                className="pl-9"
              />
            </div>

            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Statut" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les statuts</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="pending">En attente</SelectItem>
                <SelectItem value="trialing">Essai</SelectItem>
                <SelectItem value="suspended">Suspendue</SelectItem>
              </SelectContent>
            </Select>

            <Select value={planFilter} onValueChange={setPlanFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Abonnement" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les plans</SelectItem>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {planNameLabel(p.name)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Entreprise</TableHead>
                  <TableHead>Propriétaire</TableHead>
                  <TableHead>Activité</TableHead>
                  <TableHead>Abonnement</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Accès gestion</TableHead>
                  <TableHead>Créée le</TableHead>
                  <TableHead className="text-right">Fiche</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((biz) => {
                  const sub = subscriptions.find((s) => s.business_id === biz.id);
                  const planName =
                    planNameById.get(sub?.plan_id || biz.plan_id || "") || sub?.plan_id || "—";

                  return (
                    <TableRow key={biz.id}>
                      <TableCell className="font-bold">{biz.name}</TableCell>
                      <TableCell className="text-xs">
                        <div>{biz.owner_name || biz.owner || "—"}</div>
                        {biz.owner_email && (
                          <div className="text-muted-foreground">{biz.owner_email}</div>
                        )}
                      </TableCell>
                      <TableCell className="text-xs">
                        {getModuleLabel(biz.business_type)}
                      </TableCell>
                      <TableCell className="text-xs">
                        <div>{planName}</div>
                        {sub && (
                          <Badge variant="outline" className="text-[10px] mt-0.5">
                            {subscriptionStatusLabel(sub.status)}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-[10px]">
                          {businessStatusLabel(biz.status)}
                        </Badge>
                      </TableCell>
                      <TableCell>{accessBadge(biz.link?.access_status)}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {biz.created_at ? new Date(biz.created_at).toLocaleDateString() : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button asChild size="sm" variant="outline" className="gap-1 text-xs">
                          <Link to={`/partner/businesses/${biz.id}`}>
                            <Eye className="h-3.5 w-3.5" /> Fiche
                          </Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {filtered.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-10 text-muted-foreground text-sm">
                      Aucune entreprise trouvée dans votre portefeuille.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
