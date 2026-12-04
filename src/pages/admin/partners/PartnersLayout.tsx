import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  BadgeDollarSign,
  Crown,
  Handshake,
  LayoutDashboard,
  RefreshCcw,
  Settings,
  Users,
  Wallet,
} from "lucide-react";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { PartnersDataProvider, usePartnersData } from "./PartnersDataContext";
import { formatDateTime } from "./types";

const NAV_ITEMS = [
  { to: "/admin/partners", label: "Vue d'ensemble", icon: LayoutDashboard, end: true },
  { to: "/admin/partners/directory", label: "Partenaires", icon: Users },
  { to: "/admin/partners/applications", label: "Demandes", icon: Handshake },
  { to: "/admin/partners/commissions", label: "Commissions", icon: BadgeDollarSign },
  { to: "/admin/partners/payouts", label: "Paiements", icon: Wallet },
  { to: "/admin/partners/tiers", label: "Paliers", icon: Crown },
  { to: "/admin/partners/settings", label: "Paramètres", icon: Settings },
];

function PartnersSectionLayout() {
  const { profile } = useAuth();
  const location = useLocation();
  const {
    loading,
    lastUpdated,
    refresh,
    pendingApplications,
    pendingPayouts,
    programConfig,
  } = usePartnersData();

  const isActive = (to: string, end?: boolean) => {
    if (end) return location.pathname === to;
    return location.pathname === to || location.pathname.startsWith(`${to}/`);
  };

  return (
    <DashboardLayout
      role="super_admin"
      title="Partenaires"
      subtitle="Programme d'affiliation, commissions et paiements du réseau Wesd Systems"
      userName={profile?.full_name || "Super Admin"}
    >
      <div className="space-y-6">
        <div className="rounded-2xl border border-border bg-card">
          <div className="flex flex-col gap-4 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">Programme de partenariat</span>
              <Badge variant={programConfig.enabled ? "default" : "secondary"}>
                {programConfig.enabled ? "Actif" : "Désactivé"}
              </Badge>
              <span className="text-xs text-muted-foreground">
                {lastUpdated
                  ? `Dernière synchronisation : ${formatDateTime(lastUpdated.toISOString())}`
                  : "Synchronisation en cours…"}
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void refresh()}
              disabled={loading}
            >
              <RefreshCcw className={cn("mr-2 h-4 w-4", loading && "animate-spin")} />
              Actualiser
            </Button>
          </div>

          <nav className="flex gap-1 overflow-x-auto p-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isActive(item.to, item.end);
              const count =
                item.to === "/admin/partners/applications"
                  ? pendingApplications.length
                  : item.to === "/admin/partners/payouts"
                    ? pendingPayouts.length
                    : 0;

              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={cn(
                    "inline-flex flex-shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                  {count > 0 && (
                    <span
                      className={cn(
                        "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                        active
                          ? "bg-primary-foreground/20 text-primary-foreground"
                          : "bg-destructive text-destructive-foreground"
                      )}
                    >
                      {count}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        <Outlet />
      </div>
    </DashboardLayout>
  );
}

export default function PartnersLayout() {
  return (
    <PartnersDataProvider>
      <PartnersSectionLayout />
    </PartnersDataProvider>
  );
}
