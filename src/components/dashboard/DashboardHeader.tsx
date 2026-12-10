import { useState, useEffect, useMemo } from "react";
import { Bell, Search, ChevronDown, LogOut, Settings, User, Moon, Sun, Building2, Check, AlertCircle, CreditCard, Menu, Shield, ArrowLeft } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { applyBranchModule } from "@/lib/modules";
import { useCurrency } from "@/contexts/CurrencyContext";
import { CURRENCY_LIST } from "@/lib/currency";
import { ThemeColorSelector } from "@/components/shared/ThemeColorSelector";
import { supabase } from "@/lib/supabase";
import { useNavigate, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useBusinessBranches } from "@/hooks/useBusinessBranches";
import { useActiveBranchId } from "@/lib/branch";
import { useSubscriptionPaymentReminder } from "@/hooks/useSubscriptionPaymentReminder";
import { Link } from "react-router-dom";
import { LanguageSelector } from "@/components/shared/LanguageSelector";
import { GlobalSearchDialog } from "./GlobalSearchDialog";
import { ADMIN_WHATSAPP_EVENT_LABELS, sendAdminWhatsAppAlert } from "@/lib/adminWhatsApp";

interface AdminNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  metadata: Record<string, unknown> | null;
  read: boolean;
  created_at: string;
}

/**
 * Les triggers SQL (format('...%s\n...')) produisent une barre inverse suivie
 * d'un "n" littéraux, pas un vrai retour à la ligne. On les convertit à l'affichage
 * pour que le message soit lisible, y compris pour les notifications déjà en base.
 */
function formatNotificationMessage(message: string): string {
  return (message || "").replace(/\\n/g, "\n");
}

/**
 * Où emmener l'administrateur pour gérer le compte mentionné dans la notification.
 * Réservé au super admin : les notifications métier des autres rôles n'ont pas
 * d'équivalent dans la console d'administration.
 */
function resolveNotificationTarget(
  notif: AdminNotification,
  isSuperAdmin: boolean
): { path: string; label: string } | null {
  if (!isSuperAdmin) return null;

  const meta = notif.metadata ?? {};
  const readString = (key: string) =>
    typeof meta[key] === "string" && meta[key] ? (meta[key] as string) : null;

  const businessId = readString("business_id");
  const partnerId = readString("partner_id");
  const payoutId = readString("payout_id");
  const subscriptionId = readString("subscription_id");

  // Demande / paiement d'abonnement : ouvrir directement la gestion de
  // l'abonnement de l'entreprise concernée (pas sa fiche d'édition).
  if (notif.type === "subscription_request" || notif.type === "subscription_paid") {
    if (businessId) {
      const params = new URLSearchParams({ tab: "subscriptions", business_id: businessId });
      if (subscriptionId) params.set("subscription_id", subscriptionId);
      return {
        path: `/admin/subscriptions?${params.toString()}`,
        label: "Gérer l'abonnement",
      };
    }
    return { path: "/admin/subscriptions?tab=subscriptions", label: "Voir les abonnements" };
  }

  // Demande de partenariat : ouvrir la fiche de la demande dans la file.
  if (notif.type === "partner_application") {
    return partnerId
      ? {
          path: `/admin/partners/applications?partner_id=${encodeURIComponent(partnerId)}`,
          label: "Voir la demande",
        }
      : { path: "/admin/partners/applications", label: "Voir les demandes" };
  }

  // Demande de payout : ouvrir directement le paiement à traiter.
  if (notif.type === "payout_request") {
    return payoutId
      ? {
          path: `/admin/partners/payouts?payout_id=${encodeURIComponent(payoutId)}`,
          label: "Traiter le paiement",
        }
      : { path: "/admin/partners/payouts", label: "Voir les paiements" };
  }

  // Demande de paiement manuel : ouvrir directement le paiement à vérifier.
  if (notif.type === "manual_payment_request") {
    const paymentId = readString("payment_id");
    return paymentId
      ? {
          path: `/admin/manual-payments?payment_id=${encodeURIComponent(paymentId)}`,
          label: "Vérifier le paiement",
        }
      : { path: "/admin/manual-payments", label: "Voir les paiements" };
  }

  // Autres alertes métier : on ouvre la fiche de l'établissement.
  if (businessId) {
    return {
      path: `/admin/salons?business_id=${encodeURIComponent(businessId)}`,
      label: "Gérer le compte",
    };
  }

  return null;
}

interface DashboardHeaderProps {
  title?: string;
  subtitle?: string;
  userName?: string;
  userAvatar?: string;
  userRole?: string;
  onMenuToggle?: () => void;
}

const languages = [
  { code: 'fr', label: 'Français', flag: '🇫🇷' },
  { code: 'en', label: 'English', flag: '🇺🇸' },
  { code: 'es', label: 'Español', flag: '🇪🇸' },
  { code: 'ht', label: 'Kreyòl', flag: '🇭🇹' },
];

export const DashboardHeader = ({ 
  title = "", 
  subtitle, 
  userName = "Utilisateur", 
  userAvatar,
  userRole = "employee",
  onMenuToggle,
}: DashboardHeaderProps) => {
  const [showCurrencyDropdown, setShowCurrencyDropdown] = useState(false);
  const [showLangDropdown, setShowLangDropdown] = useState(false);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [selectedNotif, setSelectedNotif] = useState<AdminNotification | null>(null);
  
  const { currency, setCurrency } = useCurrency();
  const { profile, employeeSession, logoutEmployee, autoPartsStaffSession, logoutAutoPartsStaff } = useAuth();
  const { data: branches = [] } = useBusinessBranches();
  const { branchId, setActiveBranchId } = useActiveBranchId(profile?.business_id ?? null);
  const subscriptionReminder = useSubscriptionPaymentReminder();
  const { i18n } = useTranslation();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const pathDepth = location.pathname.split("/").filter(Boolean).length;
  const showBackButton = pathDepth > 1;
  const [subscriptionDialogOpen, setSubscriptionDialogOpen] = useState(false);
  const [openSearch, setOpenSearch] = useState(false);

  const initials = userName.split(" ").map(n => n[0]).join("").toUpperCase();
  const unreadCount = notifications.filter(n => !n.read).length;
  const isSuperAdmin = (profile?.role || userRole) === "super_admin";

  useEffect(() => {
    let mounted = true;
    const channel = supabase
      .channel("notifications")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications" },
        (payload) => {
          const next = payload.new as any;
          if (!mounted) return;
          setNotifications((prev) => [next, ...prev]);

          // Relais WhatsApp : uniquement côté super admin, pour les alertes
          // qui lui sont destinées. Les autres utilisateurs ne doivent jamais
          // déclencher d'envoi (le numéro admin reste côté configuration).
          if (!isSuperAdmin) return;
          const recipientRole = String(next.recipient_role || "");
          if (
            (recipientRole === "super_admin" || recipientRole === "all") &&
            ADMIN_WHATSAPP_EVENT_LABELS[next.type]
          ) {
            const target = resolveNotificationTarget(next as AdminNotification, true);
            void sendAdminWhatsAppAlert(next, target?.path ?? null);
          }
        }
      )
      .subscribe();

    const loadNotifications = async () => {
      const { data: userData } = await supabase.auth.getUser();
      const currentUserId = userData.user?.id;
      const roleFilter = profile?.role || userRole || "employee";
      if (!currentUserId) return;

      const { data } = await supabase
        .from("notifications")
        .select("id, title, message, type, metadata, read, created_at, recipient_role")
        .or(`user_id.eq.${currentUserId},recipient_role.eq.${roleFilter},recipient_role.eq.all`)
        .order("created_at", { ascending: false })
        .limit(10);

      if (mounted && data) {
        setNotifications(data as AdminNotification[]);

        // Rattrapage : si l'admin n'était pas connecté, on relaie quand même
        // les alertes récentes non lues (anti-doublon côté navigateur).
        if (isSuperAdmin) {
          const cutoff = Date.now() - 15 * 60 * 1000;
          (data as any[]).forEach((notif) => {
            const recipientRole = String(notif.recipient_role || "");
            const createdAt = new Date(notif.created_at).getTime();
            if (
              !notif.read &&
              (recipientRole === "super_admin" || recipientRole === "all") &&
              ADMIN_WHATSAPP_EVENT_LABELS[notif.type] &&
              Number.isFinite(createdAt) &&
              createdAt >= cutoff
            ) {
              const target = resolveNotificationTarget(notif as AdminNotification, true);
              void sendAdminWhatsAppAlert(notif, target?.path ?? null);
            }
          });
        }
      }
    };

    void loadNotifications();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, [profile?.role, userRole, isSuperAdmin]);

  const handleLogout = async () => {
    if (employeeSession && !profile) {
      logoutEmployee();
      navigate("/auth/login");
      return;
    }
    if (autoPartsStaffSession && !profile) {
      logoutAutoPartsStaff();
      navigate("/auth/login");
      return;
    }
    await supabase.auth.signOut();
    navigate("/");
  };

  const handleMarkAllRead = async () => {
    const { data: userData } = await supabase.auth.getUser();
    const currentUserId = userData.user?.id;
    const roleFilter = profile?.role || userRole || "employee";
    if (!currentUserId) return;

    await supabase
      .from("notifications")
      .update({ read: true })
      .or(`user_id.eq.${currentUserId},recipient_role.eq.${roleFilter},recipient_role.eq.all`);
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const handleOpenNotification = async (notif: AdminNotification) => {
    setSelectedNotif(notif);
    if (notif.read) return;

    setNotifications(prev => prev.map(n => (n.id === notif.id ? { ...n, read: true } : n)));
    const { error } = await supabase
      .from("notifications")
      .update({ read: true })
      .eq("id", notif.id);
    if (error) console.warn("[notifications] mark read failed:", error.message);
  };

  const currentLang = languages.find(l => i18n.language.startsWith(l.code)) || languages[0];
  const activeBranch = useMemo(
    () => branches.find((branch) => branch.id === branchId) ?? branches[0] ?? null,
    [branches, branchId]
  );

  useEffect(() => {
    if (branches.length > 0 && branchId) {
      const exists = branches.some(b => b.id === branchId);
      if (!exists) {
        setActiveBranchId(branches[0].id);
      }
    }
  }, [branches, branchId, setActiveBranchId]);

  const isSuperAdminUser = Boolean(
    userRole === "super_admin" ||
    profile?.role === "super_admin" ||
    profile?.role_normalized === "super_admin" ||
    profile?.email === "admin@wesdsystems.store" ||
    (typeof window !== "undefined" && window.location.pathname.startsWith("/admin"))
  );

  useEffect(() => {
    if (isSuperAdminUser || !subscriptionReminder.shouldPrompt || !subscriptionReminder.storageKey) {
      setSubscriptionDialogOpen(false);
      return;
    }

    if (subscriptionReminder.isCritical) {
      setSubscriptionDialogOpen(true);
      return;
    }

    const dismissed = sessionStorage.getItem(subscriptionReminder.storageKey) === "1";
    setSubscriptionDialogOpen(!dismissed);
  }, [subscriptionReminder.isCritical, subscriptionReminder.shouldPrompt, subscriptionReminder.storageKey, profile, isSuperAdminUser]);

  const handleSubscriptionDialogOpenChange = (open: boolean) => {
    if (isSuperAdminUser) {
      setSubscriptionDialogOpen(false);
      return;
    }
    if (subscriptionReminder.isCritical && !open) {
      return;
    }
    setSubscriptionDialogOpen(open);
    if (!open && subscriptionReminder.storageKey) {
      sessionStorage.setItem(subscriptionReminder.storageKey, "1");
    }
  };

  return (
    <>
    <header className="sticky top-0 z-30 flex h-16 items-center gap-4 
                      border-b border-border/60 dark:border-white/5 bg-background/80 dark:bg-card/80 backdrop-blur-2xl supports-[backdrop-filter]:bg-background/60 dark:supports-[backdrop-filter]:bg-card/60
                      px-6 shadow-sm">
      
      {/* Bouton retour (mobile / tablette / application Android) */}
      {showBackButton && (
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate(-1)}
          className="lg:hidden h-9 w-9 -ml-1"
          aria-label="Retour"
          title="Retour"
        >
          <ArrowLeft className="h-5 w-5" />
        </Button>
      )}

      {/* Mobile menu toggle */}
      {onMenuToggle && (
        <Button variant="ghost" size="icon" onClick={onMenuToggle} className="md:hidden h-9 w-9">
          <Menu className="h-5 w-5" />
        </Button>
      )}

      {/* Page Title */}
      <div className="flex-1 min-w-0">
        <h1 className="text-lg font-semibold truncate">{title}</h1>
        {subtitle && <p className="text-sm text-muted-foreground truncate">{subtitle}</p>}
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-2">
        
        {/* Search trigger (desktop) */}
        <button
          type="button"
          onClick={() => setOpenSearch(true)}
          className="hidden md:flex items-center relative text-left text-sm text-muted-foreground bg-background dark:bg-card/50 hover:bg-muted/50 border border-input rounded-md px-3 h-9 w-48 lg:w-64 transition-colors shadow-2xs group cursor-pointer"
          title="Rechercher (⌘K / Ctrl+K)"
        >
          <Search className="h-4 w-4 mr-2 text-muted-foreground group-hover:text-foreground shrink-0" />
          <span className="truncate">Rechercher...</span>
          <kbd className="hidden lg:inline-flex absolute right-2 top-1.5 h-5 select-none items-center gap-1 rounded border border-primary/20 bg-primary/10 px-1.5 font-mono text-[10px] font-medium text-primary/80">
            <span className="text-xs">⌘</span>K
          </kbd>
        </button>

        {/* Search trigger (mobile) */}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setOpenSearch(true)}
          className="md:hidden h-9 w-9"
          title="Rechercher"
        >
          <Search className="h-4 w-4" />
        </Button>

        {/* Theme Toggle */}
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="h-9 w-9"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          <span className="sr-only">Basculer le thème</span>
        </Button>

        {/* Color Theme Selector */}
        <ThemeColorSelector />
        
        {/* Google Translate Native Widget */}
        <LanguageSelector compact />


        {/* Currency Selector */}
        <DropdownMenu open={showCurrencyDropdown} onOpenChange={setShowCurrencyDropdown}>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="h-9 gap-1 px-2">
              <span className="text-sm font-medium">{currency.code}</span>
              <ChevronDown className="h-3 w-3 opacity-50" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-32">
            {CURRENCY_LIST.slice(0, 8).map((curr) => (
              <DropdownMenuItem
                key={curr.code}
                onClick={() => {
                  setCurrency(curr.code);
                  setShowCurrencyDropdown(false);
                }}
                className={cn(currency === curr.code && "bg-accent font-medium")}
              >
                {curr.code} - {curr.symbol}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Branch Selector */}
        {profile?.business_id && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="sm" className="h-9 gap-1 px-2 max-w-44">
                <Building2 className="h-4 w-4" />
                <span className="hidden sm:inline truncate">
                  {activeBranch?.name || "Branche"}
                </span>
                <ChevronDown className="h-3 w-3 opacity-50" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {branches.length > 0 ? (
                branches.map((branch) => (
                  <DropdownMenuItem
                    key={branch.id}
                    onClick={() => {
                      setActiveBranchId(branch.id);

                      // Legacy branches without a type inherit the business module.
                      const targetRoute = applyBranchModule(branch.business_type, profile?.business_type);
                      if (targetRoute) navigate(targetRoute);
                    }}
                    className={cn("flex items-center justify-between gap-2", branchId === branch.id && "bg-accent")}
                  >
                    <span className="truncate">{branch.name}</span>
                    {branchId === branch.id && <Check className="h-4 w-4 text-primary" />}
                  </DropdownMenuItem>
                ))
              ) : (
                <DropdownMenuItem disabled>Aucun établissement</DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {/* Notifications */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="relative h-9 w-9"
              aria-label="Notifications"
              title="Notifications"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <Badge 
                  variant="destructive" 
                  className="absolute -top-1 -right-1 h-5 w-5 p-0 flex items-center justify-center text-[10px]"
                >
                  {unreadCount > 9 ? "9+" : unreadCount}
                </Badge>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80">
            <div className="flex items-center justify-between p-3 border-b">
              <span className="font-semibold">Notifications</span>
              {unreadCount > 0 && (
                <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={handleMarkAllRead}>
                  Tout lire
                </Button>
              )}
            </div>
            <div className="max-h-80 overflow-y-auto">
              {notifications.length === 0 ? (
                <p className="p-4 text-center text-sm text-muted-foreground">Aucune notification</p>
              ) : (
                notifications.map((notif) => (
                  <DropdownMenuItem 
                    key={notif.id} 
                    onSelect={(event) => {
                      event.preventDefault();
                      void handleOpenNotification(notif);
                    }}
                    className={cn("py-3 px-4 cursor-pointer", !notif.read && "bg-accent/50")}
                  >
                    <div className="w-full">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium">{notif.title}</p>
                        {!notif.read && (
                          <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary" />
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2 whitespace-pre-line">
                        {formatNotificationMessage(notif.message)}
                      </p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {new Date(notif.created_at).toLocaleString('fr-HT', {
                          day: "2-digit",
                          month: "2-digit",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </DropdownMenuItem>
                ))
              )}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Détail d'une notification : message complet + accès au compte concerné */}
        <Dialog open={!!selectedNotif} onOpenChange={(open) => !open && setSelectedNotif(null)}>
          <DialogContent className="sm:max-w-[520px]">
            {selectedNotif && (
              <>
                <DialogHeader>
                  <DialogTitle>{selectedNotif.title}</DialogTitle>
                  <DialogDescription>
                    {new Date(selectedNotif.created_at).toLocaleString("fr-HT", {
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </DialogDescription>
                </DialogHeader>

                <div className="max-h-[50vh] overflow-y-auto rounded-xl border border-border/70 bg-muted/40 p-4 text-sm leading-relaxed whitespace-pre-line">
                  {formatNotificationMessage(selectedNotif.message)}
                </div>

                {(() => {
                  const target = resolveNotificationTarget(selectedNotif, isSuperAdminUser);
                  if (!target) return null;
                  return (
                    <div className="flex flex-col gap-2 rounded-xl border border-primary/20 bg-primary/5 p-3 sm:flex-row sm:items-center sm:justify-between">
                      <p className="text-xs text-muted-foreground">
                        Ce message concerne un compte de la plateforme.
                      </p>
                      <Button
                        size="sm"
                        onClick={() => {
                          setSelectedNotif(null);
                          navigate(target.path);
                        }}
                      >
                        {target.label}
                      </Button>
                    </div>
                  );
                })()}

                <DialogFooter>
                  <Button variant="outline" onClick={() => setSelectedNotif(null)}>
                    Fermer
                  </Button>
                </DialogFooter>
              </>
            )}
          </DialogContent>
        </Dialog>

        {/* User Profile */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="relative h-9 w-9 rounded-full">
              <Avatar className="h-9 w-9 border">
                <AvatarImage src={userAvatar} alt={userName} />
                <AvatarFallback className="bg-primary/10 text-primary text-sm">
                  {initials}
                </AvatarFallback>
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col space-y-1">
                <p className="text-sm font-medium">{userName}</p>
                <p className="text-xs text-muted-foreground capitalize">{userRole}</p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate(
              userRole === "partner" ? "/partner" :
              userRole === "employee" ? "/employee" :
              userRole === "super_admin" ? "/admin/settings" :
              window.location.pathname.startsWith("/bar") ? "/bar/settings" :
              window.location.pathname.startsWith("/pharmacie") ? "/pharmacie/settings" :
              window.location.pathname.startsWith("/pieces-auto") ? "/pieces-auto/settings" :
              window.location.pathname.startsWith("/ecole") ? "/ecole/settings" :
              window.location.pathname.startsWith("/papeterie") ? "/papeterie/settings" :
              "/salon/settings"
            )}>
              <Settings className="mr-2 h-4 w-4" />
              Paramètres
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate("/profile")}>
              <Shield className="mr-2 h-4 w-4" />
              Mon profil & Sécurité
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={handleLogout} className="text-destructive focus:text-destructive">
              <LogOut className="mr-2 h-4 w-4" />
              Déconnexion
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>

      <Dialog open={subscriptionDialogOpen && !isSuperAdminUser} onOpenChange={handleSubscriptionDialogOpenChange}>
        <DialogContent className="border-primary/20 bg-background">
          <DialogHeader>
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary sm:mx-0">
              <AlertCircle className="h-6 w-6" />
            </div>
            <DialogTitle>{subscriptionReminder.title}</DialogTitle>
            <DialogDescription className="space-y-2">
              <span>{subscriptionReminder.description}</span>
              <span className="block text-xs text-muted-foreground">
                {subscriptionReminder.businessName}
                {subscriptionReminder.planName ? ` • ${subscriptionReminder.planName}` : ""}
              </span>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-2">
            {!subscriptionReminder.isCritical && (
              <Button variant="outline" onClick={() => handleSubscriptionDialogOpenChange(false)}>
                Plus tard
              </Button>
            )}
            <Button asChild disabled={!subscriptionReminder.paymentUrl}>
              <Link to={subscriptionReminder.paymentUrl || "#"}>
                <CreditCard className="mr-2 h-4 w-4" />
                {subscriptionReminder.ctaLabel}
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Global Command Search Dialog */}
      <GlobalSearchDialog open={openSearch} onOpenChange={setOpenSearch} />
    </>
  );
};
