import { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { normalizeEmployeeRole } from "@/lib/employee-role";
import { getSalonEmployeePermissions } from "@/config/permissions";
import { hasPermission, type Permission } from "@/config/permissions";
import { glowupStore } from "@/lib/store";
import { getModuleRoute, normalizeModuleType } from "@/lib/modules";
import {
  PHARMACY_MENU_PERMISSIONS,
  SALON_MENU_PERMISSIONS,
  AUTO_PARTS_MENU_PERMISSIONS,
} from "@/config/module-menu-permissions";

type AppRole = "super_admin" | "salon_admin" | "studio_admin" | "employee" | "partner" | "school_admin" | "school_accountant" | "school_cashier" | "school_teacher" | "school_parent" | "pharmacy_admin" | "pharmacy_manager" | "pharmacy_cashier" | "pharmacy_stock_manager" | "pharmacy_accountant";

interface ProtectedRouteProps {
  children: ReactNode;
  allowedRoles?: AppRole[];
  allowAuthenticatedWithoutRole?: boolean;
  requiredPermissions?: Permission | Permission[];
}

function moduleRoute(businessType?: string | null): string {
  return getModuleRoute(businessType) || "/salon";
}

const getDefaultRouteForRole = (role?: string | null, businessType?: string | null): string => {
  if (role === "super_admin") return "/admin";
  if (role === "partner") return "/partner";
  if (role === "employee") return "/employee";
  if (role === "school_parent") return "/school/parent/dashboard";
  if (role === "school_teacher") return "/school/teacher/dashboard";
  if (role === "pharmacy_cashier") return "/pharmacie/pos";
  if (role === "pharmacy_stock_manager") return "/pharmacie/stock";
  if (role === "pharmacy_accountant") return "/pharmacie/reports";
  if (role?.startsWith("pharmacy_")) return "/pharmacie";
  return moduleRoute(businessType);
};

/**
 * Map each business_type to its expected URL prefix.
 * Used to prevent cross-module access (e.g. salon admin on /auto-parts).
 */
const MODULE_PREFIXES: Record<string, string> = {
  salon: "/salon",
  pharmacie: "/pharmacie",
  restaurant: "/bar",
  bar: "/bar",
  market: "/market",
  boutique: "/boutique",
  auto_parts: "/auto-parts",
  school_payments: "/school",
  school: "/school",
  stationery: "/stationery",
};

/**
 * Returns true if the current path belongs to a different module
 * than the user's business_type.
 */
function isWrongModule(pathname: string, businessType?: string | null): boolean {
  if (!businessType) return false;
  const normalizedType = normalizeModuleType(businessType) || businessType;
  const userPrefix = MODULE_PREFIXES[normalizedType];
  if (!userPrefix) return false;
  // Check if the path belongs to any known module prefix OTHER than the user's prefix
  return Object.values(MODULE_PREFIXES).some(
    (prefix) => prefix !== userPrefix && pathname.startsWith(prefix)
  );
}

/**
 * Normalize raw DB role → canonical AppRole.
 * studio_admin / salon_admin / owner → "studio_admin" (salon routes).
 */
const normalizeRole = (role?: string | null): AppRole | null => {
  if (!role) return null;
  if (role === "super_admin" || role === "employee" || role === "partner") return role;
  if (["owner", "salon_admin", "studio_admin"].includes(role)) return "studio_admin";
  if (["school_admin", "school_accountant", "school_cashier", "school_teacher", "school_parent"].includes(role)) return role as AppRole;
  if ([
    "pharmacy_admin",
    "pharmacy_manager",
    "pharmacy_cashier",
    "pharmacy_stock_manager",
    "pharmacy_accountant",
  ].includes(role)) return role as AppRole;
  return null;
};

export function ProtectedRoute({
  children,
  allowedRoles,
  allowAuthenticatedWithoutRole = false,
  requiredPermissions,
}: ProtectedRouteProps) {
  const { isLoading, isAuthenticated, profile, employeeSession, autoPartsStaffSession } = useAuth();
  const location = useLocation();
  const employeeRole = normalizeEmployeeRole(employeeSession?.role);
  const hasEmployeeSession = !!employeeSession && !profile && !isAuthenticated;

  // Session check not finished yet — show minimal loading screen
  if (isLoading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center font-sans font-medium text-gray-500">
        Vérification de votre session...
      </div>
    );
  }

  // Auto-parts staff session (no Supabase Auth) — check permissions
  if (!!autoPartsStaffSession && !profile && !isAuthenticated) {
    const path = location.pathname;
    if (!path.startsWith("/auto-parts")) {
      return <Navigate to="/auto-parts/pos" replace />;
    }
    const hasPerm = requiredPermissions ? hasPermission(autoPartsStaffSession.permissions, requiredPermissions) : true;
    if (requiredPermissions && !hasPerm) {
      return <Navigate to="/auto-parts/pos" replace />;
    }
    return <>{children}</>;
  }

  // Employee sessions are handled separately from Supabase auth.
  if (hasEmployeeSession) {
    const routePath = location.pathname;
    const isEmployeeRoute = routePath.startsWith("/employee");

    // Allow /employee/* routes always
    if (isEmployeeRoute) {
      return <>{children}</>;
    }

    // Build employee permissions
    const empPerms = employeeRole ? getSalonEmployeePermissions(employeeRole) : [];

    // Allow specific salon routes that employees can access
    const allowedSalonRoutes = ["/salon/clients", "/salon/pos", "/salon/reports", "/salon/appointments"];
    const isAllowedSalonRoute = allowedSalonRoutes.some(r => routePath.startsWith(r));
    if (isAllowedSalonRoute) {
      // Still check required permissions if specified
      if (requiredPermissions) {
        const permsToCheck = Array.isArray(requiredPermissions) ? requiredPermissions : [requiredPermissions];
        const hasPerm = permsToCheck.some(p => empPerms.includes(p));
        if (!hasPerm) return <Navigate to="/employee" replace />;
      }
      return <>{children}</>;
    }

    if (requiredPermissions && employeeRole) {
      const permsToCheck = Array.isArray(requiredPermissions) ? requiredPermissions : [requiredPermissions];
      const hasPerm = permsToCheck.some(p => empPerms.includes(p));
      
      if (hasPerm) {
        return <>{children}</>;
      }
    }
    
    // Default fallback if they don't have the permission
    return <Navigate to="/employee" replace />;
  }

  // Not logged in → back to login
  if (!isAuthenticated) {
    return <Navigate to="/auth/login" state={{ from: location.pathname }} replace />;
  }

  // Session exists but profile hasn't loaded from DB yet.
  // If the route allows authenticated-without-role, let them in immediately.
  // Otherwise wait briefly with a loading indicator rather than redirecting.
  if (!profile) {
    if (allowAuthenticatedWithoutRole) {
      return <>{children}</>;
    }
    // Profile is still loading in background — show brief spinner
    return (
      <div className="h-screen w-screen flex items-center justify-center font-sans font-medium text-gray-500">
        Chargement du profil...
      </div>
    );
  }

  const role = normalizeRole(profile.role_normalized ?? profile.role);
  let currentBizType = glowupStore.getActiveBusiness() || profile.business_type;
  if (role && role.startsWith("school_")) {
    currentBizType = "school";
  }
  if (role && role.startsWith("pharmacy_")) {
    currentBizType = "pharmacie";
  }
  const normalizedAllowedRoles = (allowedRoles ?? [])
    .map((r) => normalizeRole(r))
    .filter(Boolean) as AppRole[];

  // Super admins have unrestricted access to every module. This is required
  // for oversight and for the "Accéder en tant que" impersonation flow.
  if (role === "super_admin") {
    return <>{children}</>;
  }

  if (!role) {
    if (allowAuthenticatedWithoutRole) {
      return <>{children}</>;
    }
    return <Navigate to="/salon" replace />;
  }

  if (normalizedAllowedRoles.length > 0 && !normalizedAllowedRoles.includes(role)) {
    // Check if explicitly granted by custom permissions in this module
    const userPerms = (profile.permissions && profile.permissions.length > 0) ? profile.permissions : (() => {
      try {
        const keys = [
          `wesd_pharmacy_staff_permissions_${profile.business_id}`,
          `wesd_salon_staff_permissions_${profile.business_id}`,
          `wesd_auto_parts_staff_permissions_${profile.business_id}`,
        ];
        for (const k of keys) {
          const raw = localStorage.getItem(k);
          if (raw) {
            const map = JSON.parse(raw);
            if (profile.id && Array.isArray(map[profile.id])) return map[profile.id];
          }
        }
      } catch {}
      return [];
    })();
    const isGrantedByCustomPerms = userPerms.some((permId: string) => {
      const allPerms = [
        ...PHARMACY_MENU_PERMISSIONS,
        ...SALON_MENU_PERMISSIONS,
        ...AUTO_PARTS_MENU_PERMISSIONS,
      ];
      const match = allPerms.find((p) => p.id === permId);
      return match && location.pathname.startsWith(match.path);
    });

    if (!isGrantedByCustomPerms) {
      return <Navigate to={getDefaultRouteForRole(role, currentBizType)} replace />;
    }
  }

  // Cross-module guard: prevent admins from accessing another business's module.
  // We use the currently active business type (from store) to allow multi-branch companies
  // to seamlessly switch between modules (e.g. from Salon to School).

  if (isWrongModule(location.pathname, currentBizType)) {
    return <Navigate to={getDefaultRouteForRole(role, currentBizType)} replace />;
  }

  // School permissions check
  if (role.startsWith('school_') && role !== 'school_admin' && role !== 'school_parent') {
    if (requiredPermissions) {
      const userPerms = profile.permissions || [];
      const permsToCheck = Array.isArray(requiredPermissions) ? requiredPermissions : [requiredPermissions];
      
      const hasPerm = permsToCheck.some(p => userPerms.includes(p));
      if (!hasPerm) {
        return <Navigate to={getDefaultRouteForRole(role, currentBizType)} replace />;
      }
    }
  }

  return <>{children}</>;
}
