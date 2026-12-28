import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import { CurrencyProvider } from "@/contexts/CurrencyContext";
import { PricingProvider } from "@/contexts/PricingContext";
import { ColorThemeProvider } from "@/contexts/ColorThemeContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { ImpersonationProvider } from "@/contexts/ImpersonationContext";
import { ImpersonationBanner } from "@/components/admin/ImpersonationBanner";
import { AndroidBackButton } from "@/components/system/AndroidBackButton";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import { Suspense, lazy } from "react";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { OfflineBanner } from "@/components/shared/OfflineBanner";
import { PWAInstallPrompt } from "@/components/shared/PWAInstallPrompt";

// Pages
import Landing from "./pages/Landing";
import Login from "./pages/auth/Login";
// Pharmacy Pages
import PharmacyDashboard from "./pages/pharmacy/Dashboard";
import PharmacySettings from "./pages/pharmacy/Settings";
import PharmacyProducts from "./pages/pharmacy/Products";
import PharmacyCategories from "./pages/pharmacy/Categories";
import PharmacyBatches from "./pages/pharmacy/Batches";
import PharmacySuppliers from "./pages/pharmacy/Suppliers";
import PharmacyPurchases from "./pages/pharmacy/Purchases";
import PharmacyStock from "./pages/pharmacy/Stock";
import PharmacyPOS from "./pages/pharmacy/POS";
import PharmacyPatients from "./pages/pharmacy/Patients";
import PharmacyPrescriptions from "./pages/pharmacy/Prescriptions";
import PharmacyCredits from "./pages/pharmacy/Credits";
import PharmacyRegisters from "./pages/pharmacy/Registers";
import PharmacyReports from "./pages/pharmacy/Reports";
import PharmacyWhatsappSettings from "./pages/pharmacy/settings/WhatsappSettings";
import PharmacyNotifications from "./pages/pharmacy/Notifications";
import PharmacyStaff from "./pages/pharmacy/Staff";
import ForgotPassword from "./pages/auth/ForgotPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import Register from "./pages/auth/Register";
import PartnerRegister from "./pages/auth/PartnerRegister";
import MonCashConfirmation from "./pages/MonCashConfirmation";
import MonCashSubscriptionPay from "./pages/MonCashSubscriptionPay";
import PayPalConfirmation from "./pages/PayPalConfirmation";
import SuperAdminDashboard from "./pages/admin/Dashboard";
import SuperAdminSalons from "./pages/admin/Salons";
import SuperAdminModules from "./pages/admin/Modules";
import SuperAdminSubscriptions from "./pages/admin/Subscriptions";
import PartnersLayout from "./pages/admin/partners/PartnersLayout";
import PartnersOverview from "./pages/admin/partners/Overview";
import PartnersDirectory from "./pages/admin/partners/Directory";
import PartnerDetail from "./pages/admin/partners/PartnerDetail";
import PartnerApplications from "./pages/admin/partners/Applications";
import PartnerCommissions from "./pages/admin/partners/Commissions";
import PartnerPayouts from "./pages/admin/partners/Payouts";
import PartnerTiers from "./pages/admin/partners/Tiers";
import PartnerSettings from "./pages/admin/partners/Settings";
import SuperAdminSettings from "./pages/admin/Settings";
import SuperAdminManualPaymentsPage from "./pages/admin/ManualPayments";
import BusinessHealthDashboard from "./pages/admin/BusinessHealthDashboard";
import FocusMode from "./pages/admin/FocusMode";
import SecuritySettings from "./pages/admin/SecuritySettings";
import FeatureFlagsDashboard from "./pages/admin/FeatureFlagsDashboard";
import SalonDashboard from "./pages/salon/Dashboard";
import ClientsPage from "./pages/salon/Clients";
import ServicesPage from "./pages/salon/Services";
import AppointmentsPage from "./pages/salon/Appointments";
import SalonEmployees from "./pages/salon/Employees";
import SalonSettings from "./pages/salon/Settings";
import ProfilePage from "./pages/shared/ProfilePage";
import InventoryPage from "./pages/salon/Inventory";
import POSPage from "./pages/salon/POS";
import SalesAnalyticsPage from "./pages/salon/SalesAnalytics";
import ProductsPage from "./pages/salon/Products";
import ExpensesPage from "./pages/salon/Expenses";
import ReportsPage from "./pages/salon/Reports";
import PromotionsPage from "./pages/salon/Promotions";
import EmployeeDashboard from "./pages/employee/Dashboard";
import EmployeeSchedule from "./pages/employee/Schedule";
import PartnerLayout from "./pages/partner/PartnerLayout";
import PartnerOverview from "./pages/partner/Overview";
import PartnerBusinesses from "./pages/partner/Businesses";
import PartnerCreateBusiness from "./pages/partner/CreateBusiness";
import PartnerBusinessDetail from "./pages/partner/BusinessDetail";
import PartnerLeads from "./pages/partner/Leads";
import PartnerSales from "./pages/partner/Sales";
import PartnerSubscriptions from "./pages/partner/Subscriptions";
import PartnerCommissionsPortal from "./pages/partner/Commissions";
import PartnerWalletPage from "./pages/partner/Wallet";
import PartnerPayoutsPage from "./pages/partner/Payouts";
import PartnerSupport from "./pages/partner/Support";
import PartnerReferrals from "./pages/partner/Referrals";
import PartnerSettingsPage from "./pages/partner/Settings";
import BarDashboard from "./pages/bar/Dashboard";
import BarPOS from "./pages/bar/POS";
import BarProducts from "./pages/bar/Products";
import BarInventory from "./pages/bar/Inventory";
import BarCocktails from "./pages/bar/Cocktails";
import BarHotel from "./pages/bar/Hotel";
import BarClients from "./pages/bar/Clients";
import BarStaff from "./pages/bar/Staff";
import BarSettings from "./pages/bar/Settings";
const AutoPartsDashboard = lazy(() => import("./pages/auto-parts/Dashboard"));
const AutoPartsProducts = lazy(() => import("./pages/auto-parts/Products"));
const AutoPartsCategories = lazy(() => import("./pages/auto-parts/Categories"));
const AutoPartsBrands = lazy(() => import("./pages/auto-parts/Brands"));
const AutoPartsModels = lazy(() => import("./pages/auto-parts/Models"));
const AutoPartsCompatibilities = lazy(() => import("./pages/auto-parts/Compatibilities"));
const AutoPartsSuppliers = lazy(() => import("./pages/auto-parts/Suppliers"));
const AutoPartsClients = lazy(() => import("./pages/auto-parts/Clients"));
const AutoPartsPOS = lazy(() => import("./pages/auto-parts/POS"));

// Stationery
const StationeryDashboard = lazy(() => import("./pages/stationery/Dashboard"));
const StationeryProducts = lazy(() => import("./pages/stationery/Products"));
const StationeryCategories = lazy(() => import("./pages/stationery/Categories"));
const StationeryCustomers = lazy(() => import("./pages/stationery/Customers"));
const StationerySuppliers = lazy(() => import("./pages/stationery/Suppliers"));
const StationeryPurchases = lazy(() => import("./pages/stationery/Purchases"));
const StationerySales = lazy(() => import("./pages/stationery/Sales"));
const StationeryPOS = lazy(() => import("./pages/stationery/POS"));
const StationeryExpenses = lazy(() => import("./pages/stationery/Expenses"));
const StationeryInventory = lazy(() => import("./pages/stationery/Inventory"));
const StationeryReports = lazy(() => import("./pages/stationery/Reports"));
const StationerySettings = lazy(() => import("./pages/stationery/Settings"));

const HardwareDashboard = lazy(() => import("./pages/hardware/Dashboard"));
const HardwareProducts = lazy(() => import("./pages/hardware/Products"));
const HardwareCategories = lazy(() => import("./pages/hardware/Categories"));
const HardwareCustomers = lazy(() => import("./pages/hardware/Customers"));
const HardwareSuppliers = lazy(() => import("./pages/hardware/Suppliers"));
const HardwarePOS = lazy(() => import("./pages/hardware/POS"));
const HardwareExpenses = lazy(() => import("./pages/hardware/Expenses"));
const HardwareInventory = lazy(() => import("./pages/hardware/Inventory"));
const HardwareReports = lazy(() => import("./pages/hardware/Reports"));
const HardwareSettings = lazy(() => import("./pages/hardware/Settings"));
const HardwarePurchases = lazy(() => import("./pages/hardware/Purchases"));
const HardwareInvoices = lazy(() => import("./pages/hardware/Invoices"));

const GroceryDashboard = lazy(() => import("./pages/grocery/Dashboard"));
const GroceryProducts = lazy(() => import("./pages/grocery/Products"));
const GroceryCategories = lazy(() => import("./pages/grocery/Categories"));
const GroceryCustomers = lazy(() => import("./pages/grocery/Customers"));
const GrocerySuppliers = lazy(() => import("./pages/grocery/Suppliers"));
const GroceryPOS = lazy(() => import("./pages/grocery/POS"));
const GroceryExpenses = lazy(() => import("./pages/grocery/Expenses"));
const GroceryInventory = lazy(() => import("./pages/grocery/Inventory"));
const GroceryReports = lazy(() => import("./pages/grocery/Reports"));
const GrocerySettings = lazy(() => import("./pages/grocery/Settings"));
const GroceryPurchases = lazy(() => import("./pages/grocery/Purchases"));

// School
import SchoolDashboard from "./pages/school/Dashboard";
import SchoolSettings from "./pages/school/Settings";
import ReportBuilder from "./pages/school/builder/ReportBuilder";
import SchoolAcademicYears from "./pages/school/AcademicYears";
import SchoolClasses from "./pages/school/Classes";
import SchoolSubjects from "./pages/school/Subjects";
import SchoolFees from "./pages/school/Fees";
import SchoolStudents from "./pages/school/Students";
import SchoolParents from "./pages/school/Parents";
import SchoolTeachers from "./pages/school/Teachers";
import SchoolInvoices from "./pages/school/Invoices";
import SchoolPayments from "./pages/school/Payments";
import SchoolPayroll from "./pages/school/Payroll";
import SchoolAttendance from "./pages/school/Attendance";
import SchoolTimetables from "./pages/school/Timetables";
import SchoolGrades from "./pages/school/Grades";
const SchoolExpenses = lazy(() => import("@/pages/school/Expenses"));
const SchoolInventory = lazy(() => import("@/pages/school/Inventory"));
const SchoolPOS = lazy(() => import("@/pages/school/POS"));
const SchoolReports = lazy(() => import("@/pages/school/Reports"));
import ParentDashboard from "./pages/school/parent/Dashboard";
import TeacherLogin from "./pages/school/TeacherLogin";
import TeacherDashboard from "./pages/school/TeacherDashboard";
import TeacherGrades from "./pages/school/TeacherGrades";
import TeacherAttendance from "./pages/school/TeacherAttendance";
import EnrollmentsPage from "./pages/school/enrollments/EnrollmentsPage";
import StudentFinancialSheet from "./pages/school/finance/StudentFinancialSheet";
import SchoolStaff from "./pages/school/Staff";
import { SchoolProviderWrapper } from "./modules/school/providers/SchoolProvider";
const AutoPartsPurchases = lazy(() => import("./pages/auto-parts/Purchases"));
const AutoPartsStockMovements = lazy(() => import("./pages/auto-parts/StockMovements"));
const AutoPartsSettings = lazy(() => import("./pages/auto-parts/Settings"));
const AutoPartsReports = lazy(() => import("./pages/auto-parts/Reports"));
const AutoPartsStaff = lazy(() => import("./pages/auto-parts/Staff"));
const AutoPartsReturns = lazy(() => import("./pages/auto-parts/Returns"));
const AutoPartsInvoices = lazy(() => import("./pages/auto-parts/Invoices"));
const AutoPartsQuotes = lazy(() => import("./pages/auto-parts/Quotes"));
const AutoPartsDeliveryNotes = lazy(() => import("./pages/auto-parts/DeliveryNotes"));
const AutoPartsBranches = lazy(() => import("./pages/auto-parts/Branches"));
import NotFound from "./pages/NotFound";
import { PERMISSIONS, type Permission } from "@/config/permissions";

import SalonBranches from "./pages/salon/Branches";

function AnalyticsAliasRedirect() {
  const target = window.location.pathname.replace(/\/analytics\/?$/, "/sales-analytics");
  return <Navigate to={target} replace />;
}

const salonAdminRoutes: { path: string; element: JSX.Element; permission?: Permission }[] = [
  { path: "", element: <SalonDashboard />, permission: PERMISSIONS.DASHBOARD_VIEW },
  { path: "/clients", element: <ClientsPage />, permission: PERMISSIONS.CLIENTS_READ },
  { path: "/services", element: <ServicesPage />, permission: PERMISSIONS.SERVICES_MANAGE },
  { path: "/appointments", element: <AppointmentsPage />, permission: PERMISSIONS.APPOINTMENTS_VIEW },
  { path: "/employees", element: <SalonEmployees />, permission: PERMISSIONS.STAFF_MANAGE },
  { path: "/settings", element: <SalonSettings />, permission: PERMISSIONS.SETTINGS_MANAGE },
  { path: "/profile", element: <ProfilePage /> },
  { path: "/inventory", element: <InventoryPage />, permission: PERMISSIONS.STOCK_VIEW },
  { path: "/pos", element: <POSPage />, permission: PERMISSIONS.POS_VIEW },
  { path: "/sales-analytics", element: <SalesAnalyticsPage />, permission: PERMISSIONS.ANALYTICS_VIEW },
  { path: "/analytics", element: <AnalyticsAliasRedirect /> },
  { path: "/products", element: <ProductsPage />, permission: PERMISSIONS.PRODUCTS_READ },
  { path: "/expenses", element: <ExpensesPage />, permission: PERMISSIONS.EXPENSES_MANAGE },
  { path: "/reports", element: <ReportsPage />, permission: PERMISSIONS.REPORTS_VIEW },
  { path: "/promotions", element: <PromotionsPage />, permission: PERMISSIONS.PROMOTIONS_MANAGE },
  { path: "/branches", element: <SalonBranches />, permission: PERMISSIONS.SETTINGS_MANAGE },
];

type ModuleRoute = { path: string; element: JSX.Element; permission?: Permission };

const hardwareAdminRoutes: ModuleRoute[] = [
  { path: "/hardware", element: <HardwareDashboard />, permission: PERMISSIONS.DASHBOARD_VIEW },
  { path: "/hardware/products", element: <HardwareProducts />, permission: PERMISSIONS.PRODUCTS_READ },
  { path: "/hardware/categories", element: <HardwareCategories />, permission: PERMISSIONS.CATEGORIES_MANAGE },
  { path: "/hardware/clients", element: <HardwareCustomers />, permission: PERMISSIONS.CLIENTS_READ },
  { path: "/hardware/suppliers", element: <HardwareSuppliers />, permission: PERMISSIONS.SUPPLIERS_MANAGE },
  { path: "/hardware/pos", element: <HardwarePOS />, permission: PERMISSIONS.POS_VIEW },
  { path: "/hardware/invoices", element: <HardwareInvoices />, permission: PERMISSIONS.SALES_TODAY },
  { path: "/hardware/purchases", element: <HardwarePurchases />, permission: PERMISSIONS.PURCHASES_MANAGE },
  { path: "/hardware/inventory", element: <HardwareInventory />, permission: PERMISSIONS.STOCK_VIEW },
  { path: "/hardware/expenses", element: <HardwareExpenses />, permission: PERMISSIONS.EXPENSES_MANAGE },
  { path: "/hardware/reports", element: <HardwareReports />, permission: PERMISSIONS.REPORTS_VIEW },
  { path: "/hardware/settings", element: <HardwareSettings />, permission: PERMISSIONS.SETTINGS_MANAGE },
];

const groceryAdminRoutes: ModuleRoute[] = [
  { path: "/grocery", element: <GroceryDashboard />, permission: PERMISSIONS.DASHBOARD_VIEW },
  { path: "/grocery/products", element: <GroceryProducts />, permission: PERMISSIONS.PRODUCTS_READ },
  { path: "/grocery/categories", element: <GroceryCategories />, permission: PERMISSIONS.CATEGORIES_MANAGE },
  { path: "/grocery/clients", element: <GroceryCustomers />, permission: PERMISSIONS.CLIENTS_READ },
  { path: "/grocery/suppliers", element: <GrocerySuppliers />, permission: PERMISSIONS.SUPPLIERS_MANAGE },
  { path: "/grocery/pos", element: <GroceryPOS />, permission: PERMISSIONS.POS_VIEW },
  { path: "/grocery/purchases", element: <GroceryPurchases />, permission: PERMISSIONS.PURCHASES_MANAGE },
  { path: "/grocery/inventory", element: <GroceryInventory />, permission: PERMISSIONS.STOCK_VIEW },
  { path: "/grocery/expenses", element: <GroceryExpenses />, permission: PERMISSIONS.EXPENSES_MANAGE },
  { path: "/grocery/reports", element: <GroceryReports />, permission: PERMISSIONS.REPORTS_VIEW },
  { path: "/grocery/settings", element: <GrocerySettings />, permission: PERMISSIONS.SETTINGS_MANAGE },
];

const queryClient = new QueryClient();
const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem={false} storageKey="wesd-theme">
        <ColorThemeProvider>
        <CurrencyProvider>
          <PricingProvider>
            <ImpersonationProvider>
              <AuthProvider>
              <TooltipProvider>
                <Toaster />
                <Sonner />
                <ImpersonationBanner />
                <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
                  <AndroidBackButton />
                  <Suspense fallback={<div className="h-screen w-screen flex items-center justify-center font-sans font-medium text-gray-500">Chargement de la plateforme...</div>}>
                    <Routes>
                {/* Public Routes */}
                <Route path="/" element={<Landing />} />
                <Route path="/auth/login" element={<Login />} />
                <Route path="/login" element={<Login />} />
                <Route path="/auth/forgot-password" element={<ForgotPassword />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/auth/reset-password" element={<ResetPassword />} />
                <Route path="/reset-password" element={<ResetPassword />} />
                <Route path="/auth/register" element={<Register />} />
                <Route path="/register" element={<Register />} />
                <Route path="/register/partner" element={<PartnerRegister />} />
                <Route path="/become-partner" element={<PartnerRegister />} />
                <Route path="/inscription-partenaire" element={<PartnerRegister />} />
                <Route path="/devenir-partenaire" element={<PartnerRegister />} />
                <Route path="/moncash/confirmation" element={<MonCashConfirmation />} />
                <Route path="/billing/moncash" element={<MonCashSubscriptionPay />} />
                <Route path="/paypal/confirmation" element={<PayPalConfirmation />} />

                {/* Super Admin Routes */}
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin"]}>
                      <SuperAdminDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/salons"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin"]}>
                      <SuperAdminSalons />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/modules"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin"]}>
                      <SuperAdminModules />
                    </ProtectedRoute>
                  }
                />
                <Route path="/admin/catalog" element={<Navigate to="/admin/modules" replace />} />
                <Route
                  path="/admin/subscriptions"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin"]}>
                      <SuperAdminSubscriptions />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/partners"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin"]}>
                      <PartnersLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<PartnersOverview />} />
                  <Route path="directory" element={<PartnersDirectory />} />
                  <Route path="directory/:partnerId" element={<PartnerDetail />} />
                  <Route path="applications" element={<PartnerApplications />} />
                  <Route path="commissions" element={<PartnerCommissions />} />
                  <Route path="payouts" element={<PartnerPayouts />} />
                  <Route path="tiers" element={<PartnerTiers />} />
                  <Route path="settings" element={<PartnerSettings />} />
                </Route>
                <Route
                  path="/admin/settings"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin"]}>
                      <SuperAdminSettings />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/manual-payments"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin"]}>
                      <SuperAdminManualPaymentsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/sante-entreprise"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin"]}>
                      <BusinessHealthDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/mode-focus"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin"]}>
                      <FocusMode />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/security-settings"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin"]}>
                      <SecuritySettings />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/feature-flags"
                  element={
                    <ProtectedRoute allowedRoles={["super_admin"]}>
                      <FeatureFlagsDashboard />
                    </ProtectedRoute>
                  }
                />
              
                {/* Global Account & Profile Route for all business admins */}
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute allowAuthenticatedWithoutRole>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />

                {/* Salon / Market / Boutique Routes */}
                {(["salon", "market", "boutique"] as const).flatMap(prefix =>
                  salonAdminRoutes.map(route => (
                    <Route
                      key={`${prefix}/${route.path}`}
                      path={`/${prefix}${route.path}`}
                        element={
                          <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={route.permission}>
                            {route.element}
                          </ProtectedRoute>
                        }
                    />
                  )).concat(
                    <Route
                      key={`${prefix}/beverages`}
                      path={`/${prefix}/beverages`}
                      element={
                        <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole>
                          <Navigate to={`/${prefix}/products`} replace />
                        </ProtectedRoute>
                      }
                    />
                  )
                )}
                <Route
                  path="/services"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole>
                      <ServicesPage />
                    </ProtectedRoute>
                  }
                />

                {/* Bar & Restaurant Routes */}
                <Route
                  path="/bar"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "bar_admin"]} allowAuthenticatedWithoutRole>
                      <BarDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/bar/pos"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "bar_admin", "employee"]} allowAuthenticatedWithoutRole>
                      <BarPOS />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/bar/products"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "bar_admin", "admin"]} allowAuthenticatedWithoutRole>
                      <BarProducts />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/bar/inventory"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "bar_admin"]} allowAuthenticatedWithoutRole>
                      <BarInventory />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/bar/cocktails"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "bar_admin"]} allowAuthenticatedWithoutRole>
                      <BarCocktails />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/bar/hotel"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "bar_admin", "employee"]} allowAuthenticatedWithoutRole>
                      <BarHotel />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/bar/clients"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "bar_admin", "employee", "admin"]} allowAuthenticatedWithoutRole>
                      <BarClients />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/bar/staff"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "bar_admin", "admin"]} allowAuthenticatedWithoutRole>
                      <BarStaff />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/bar/employees"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "bar_admin", "admin"]} allowAuthenticatedWithoutRole>
                      <BarStaff />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/bar/settings"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "bar_admin", "admin"]} allowAuthenticatedWithoutRole>
                      <BarSettings />
                    </ProtectedRoute>
                  }
                />

                {/* Employee Routes */}
                <Route
                  path="/employee"
                  element={
                    <ProtectedRoute allowedRoles={["employee"]}>
                      <EmployeeDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/employee/pos"
                  element={
                    <ProtectedRoute allowedRoles={["employee"]}>
                      <POSPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/employee/schedule"
                  element={
                    <ProtectedRoute allowedRoles={["employee"]}>
                      <EmployeeSchedule />
                    </ProtectedRoute>
                  }
                />

                {/* Partner Routes (Shopify Partners Architecture) */}
                <Route
                  path="/partner"
                  element={
                    <ProtectedRoute allowedRoles={["partner"]}>
                      <PartnerLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<PartnerOverview />} />
                  <Route path="businesses" element={<PartnerBusinesses />} />
                  <Route path="businesses/new" element={<PartnerCreateBusiness />} />
                  <Route path="businesses/:businessId" element={<PartnerBusinessDetail />} />
                  <Route path="clients" element={<PartnerBusinesses />} />
                  <Route path="leads" element={<PartnerLeads />} />
                  <Route path="sales" element={<PartnerSales />} />
                  <Route path="subscriptions" element={<PartnerSubscriptions />} />
                  <Route path="commissions" element={<PartnerCommissionsPortal />} />
                  <Route path="wallet" element={<PartnerWalletPage />} />
                  <Route path="payouts" element={<PartnerPayoutsPage />} />
                  <Route path="support" element={<PartnerSupport />} />
                  <Route path="referrals" element={<PartnerReferrals />} />
                  <Route path="marketing" element={<PartnerReferrals />} />
                  <Route path="reports" element={<PartnerOverview />} />
                  <Route path="settings" element={<PartnerSettingsPage />} />
                </Route>

                {/* Auto Parts Routes */}
                <Route
                  path="/auto-parts"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.DASHBOARD_VIEW}>
                      <AutoPartsDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/products"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.PRODUCTS_READ}>
                      <AutoPartsProducts />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/categories"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.CATEGORIES_MANAGE}>
                      <AutoPartsCategories />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/brands"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.BRANDS_MANAGE}>
                      <AutoPartsBrands />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/models"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.MODELS_MANAGE}>
                      <AutoPartsModels />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/compatibilities"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.COMPATIBILITIES_MANAGE}>
                      <AutoPartsCompatibilities />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/suppliers"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.SUPPLIERS_MANAGE}>
                      <AutoPartsSuppliers />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/clients"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.CLIENTS_READ}>
                      <AutoPartsClients />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/pos"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.POS_VIEW}>
                      <AutoPartsPOS />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/purchases"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.PURCHASES_MANAGE}>
                      <AutoPartsPurchases />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/stock-movements"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.STOCK_VIEW}>
                      <AutoPartsStockMovements />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/reports"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.REPORTS_VIEW}>
                      <AutoPartsReports />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/returns"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.RETURNS_MANAGE}>
                      <AutoPartsReturns />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/settings"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.SETTINGS_MANAGE}>
                      <AutoPartsSettings />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/invoices"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.DASHBOARD_VIEW}>
                      <AutoPartsInvoices />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/quotes"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.DASHBOARD_VIEW}>
                      <AutoPartsQuotes />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/delivery-notes"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.DASHBOARD_VIEW}>
                      <AutoPartsDeliveryNotes />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/branches"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.SETTINGS_MANAGE}>
                      <AutoPartsBranches />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/auto-parts/staff"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.STAFF_MANAGE}>
                      <AutoPartsStaff />
                    </ProtectedRoute>
                  }
                />

                {/* Stationery Routes */}
                <Route
                  path="/stationery"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.DASHBOARD_VIEW}>
                      <StationeryDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/stationery/products"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.PRODUCTS_READ}>
                      <StationeryProducts />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/stationery/categories"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.CATEGORIES_MANAGE}>
                      <StationeryCategories />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/stationery/customers"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.CLIENTS_READ}>
                      <StationeryCustomers />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/stationery/suppliers"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.SUPPLIERS_READ}>
                      <StationerySuppliers />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/stationery/purchases"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.PURCHASES_MANAGE}>
                      <StationeryPurchases />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/stationery/sales"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.SALES_TODAY}>
                      <StationerySales />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/stationery/pos"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.POS_VIEW}>
                      <StationeryPOS />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/stationery/expenses"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.EXPENSES_MANAGE}>
                      <StationeryExpenses />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/stationery/inventory"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.STOCK_VIEW}>
                      <StationeryInventory />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/stationery/reports"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.REPORTS_VIEW}>
                      <StationeryReports />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/stationery/settings"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin"]} allowAuthenticatedWithoutRole requiredPermissions={PERMISSIONS.SETTINGS_MANAGE}>
                      <StationerySettings />
                    </ProtectedRoute>
                  }
                />


                {/* Hardware (Quincaillerie) Routes */}
                {hardwareAdminRoutes.map((route) => (
                  <Route
                    key={route.path}
                    path={route.path}
                    element={
                      <ProtectedRoute
                        allowedRoles={["salon_admin"]}
                        allowAuthenticatedWithoutRole
                        requiredPermissions={route.permission}
                      >
                        {route.element}
                      </ProtectedRoute>
                    }
                  />
                ))}

                {/* Grocery (Provision alimentaire) Routes */}
                {groceryAdminRoutes.map((route) => (
                  <Route
                    key={route.path}
                    path={route.path}
                    element={
                      <ProtectedRoute
                        allowedRoles={["salon_admin"]}
                        allowAuthenticatedWithoutRole
                        requiredPermissions={route.permission}
                      >
                        {route.element}
                      </ProtectedRoute>
                    }
                  />
                ))}

                {/* School Routes */}
                <Route path="/school/teacher-login" element={<TeacherLogin />} />
                <Route element={<SchoolProviderWrapper />}>
                  <Route
                    path="/school"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier"]} allowAuthenticatedWithoutRole>
                      <SchoolDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/teacher/dashboard"
                  element={
                    <ProtectedRoute allowedRoles={["school_teacher"]} allowAuthenticatedWithoutRole>
                      <TeacherDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/teacher/grades"
                  element={
                    <ProtectedRoute allowedRoles={["school_teacher"]} allowAuthenticatedWithoutRole>
                      <TeacherGrades />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/teacher/attendance"
                  element={
                    <ProtectedRoute allowedRoles={["school_teacher"]} allowAuthenticatedWithoutRole>
                      <TeacherAttendance />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/school/staff"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_STAFF} allowAuthenticatedWithoutRole>
                      <SchoolStaff />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/settings"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_SETTINGS} allowAuthenticatedWithoutRole>
                      <SchoolSettings />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/settings/builder"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_SETTINGS} allowAuthenticatedWithoutRole>
                      <ReportBuilder />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/academic-years"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_ACADEMIC_YEARS} allowAuthenticatedWithoutRole>
                      <SchoolAcademicYears />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/classes"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_CLASSES} allowAuthenticatedWithoutRole>
                      <SchoolClasses />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/subjects"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_CLASSES} allowAuthenticatedWithoutRole>
                      <SchoolSubjects />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/fees"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_FEES} allowAuthenticatedWithoutRole>
                      <SchoolFees />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/students"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_STUDENTS} allowAuthenticatedWithoutRole>
                      <SchoolStudents />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/attendance"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_STUDENTS} allowAuthenticatedWithoutRole>
                      <SchoolAttendance />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/timetables"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_CLASSES} allowAuthenticatedWithoutRole>
                      <SchoolTimetables />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/grades"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_CLASSES} allowAuthenticatedWithoutRole>
                      <SchoolGrades />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/enrollments"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_ENROLLMENTS} allowAuthenticatedWithoutRole>
                      <EnrollmentsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/finance/student"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_FINANCE} allowAuthenticatedWithoutRole>
                      <StudentFinancialSheet />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/parents"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_PARENTS} allowAuthenticatedWithoutRole>
                      <SchoolParents />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/teachers"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_TEACHERS} allowAuthenticatedWithoutRole>
                      <SchoolTeachers />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/invoices"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_INVOICES} allowAuthenticatedWithoutRole>
                      <SchoolInvoices />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/payments"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_PAYMENTS} allowAuthenticatedWithoutRole>
                      <SchoolPayments />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/expenses"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_EXPENSES} allowAuthenticatedWithoutRole>
                      <SchoolExpenses />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/payroll"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_EXPENSES} allowAuthenticatedWithoutRole>
                      <SchoolPayroll />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/inventory"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier", "school_teacher"]} requiredPermissions={PERMISSIONS.SCHOOL_INVENTORY} allowAuthenticatedWithoutRole>
                      <SchoolInventory />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/pos"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant", "school_cashier"]} requiredPermissions={PERMISSIONS.SCHOOL_POS} allowAuthenticatedWithoutRole>
                      <SchoolPOS />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/reports"
                  element={
                    <ProtectedRoute allowedRoles={["salon_admin", "school_admin", "school_accountant"]} requiredPermissions={PERMISSIONS.SCHOOL_REPORTS} allowAuthenticatedWithoutRole>
                      <SchoolReports />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/school/parent/dashboard"
                  element={
                    <ProtectedRoute allowedRoles={["school_parent"]} allowAuthenticatedWithoutRole>
                      <ParentDashboard />
                    </ProtectedRoute>
                  }
                />
                </Route>

                {/* Pharmacy Routes */}
                <Route path="/pharmacie" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin", "pharmacy_manager", "pharmacy_accountant", "pharmacy_cashier", "pharmacy_stock_manager"]} allowAuthenticatedWithoutRole><PharmacyDashboard /></ProtectedRoute>} />
                <Route path="/pharmacie/settings" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin"]} allowAuthenticatedWithoutRole><PharmacySettings /></ProtectedRoute>} />
                <Route path="/pharmacie/products" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin", "pharmacy_manager", "pharmacy_stock_manager"]} allowAuthenticatedWithoutRole><PharmacyProducts /></ProtectedRoute>} />
                <Route path="/pharmacie/categories" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin", "pharmacy_manager", "pharmacy_stock_manager"]} allowAuthenticatedWithoutRole><PharmacyCategories /></ProtectedRoute>} />
                <Route path="/pharmacie/batches" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin", "pharmacy_manager", "pharmacy_stock_manager"]} allowAuthenticatedWithoutRole><PharmacyBatches /></ProtectedRoute>} />
                <Route path="/pharmacie/suppliers" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin", "pharmacy_manager", "pharmacy_stock_manager"]} allowAuthenticatedWithoutRole><PharmacySuppliers /></ProtectedRoute>} />
                <Route path="/pharmacie/purchases" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin", "pharmacy_manager", "pharmacy_stock_manager"]} allowAuthenticatedWithoutRole><PharmacyPurchases /></ProtectedRoute>} />
                <Route path="/pharmacie/stock" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin", "pharmacy_manager", "pharmacy_stock_manager"]} allowAuthenticatedWithoutRole><PharmacyStock /></ProtectedRoute>} />
                <Route path="/pharmacie/pos" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin", "pharmacy_manager", "pharmacy_cashier"]} allowAuthenticatedWithoutRole><PharmacyPOS /></ProtectedRoute>} />
                <Route path="/pharmacie/patients" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin", "pharmacy_manager", "pharmacy_accountant", "pharmacy_cashier"]} allowAuthenticatedWithoutRole><PharmacyPatients /></ProtectedRoute>} />
                <Route path="/pharmacie/prescriptions" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin", "pharmacy_manager", "pharmacy_cashier"]} allowAuthenticatedWithoutRole><PharmacyPrescriptions /></ProtectedRoute>} />
                <Route path="/pharmacie/credits" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin", "pharmacy_manager", "pharmacy_accountant", "pharmacy_cashier"]} allowAuthenticatedWithoutRole><PharmacyCredits /></ProtectedRoute>} />
                <Route path="/pharmacie/registers" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin", "pharmacy_manager", "pharmacy_accountant", "pharmacy_cashier"]} allowAuthenticatedWithoutRole><PharmacyRegisters /></ProtectedRoute>} />
                <Route path="/pharmacie/employees" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin"]} allowAuthenticatedWithoutRole><PharmacyStaff /></ProtectedRoute>} />
                <Route path="/pharmacie/reports" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin", "pharmacy_manager", "pharmacy_accountant"]} allowAuthenticatedWithoutRole><PharmacyReports /></ProtectedRoute>} />
                <Route path="/pharmacie/whatsapp-settings" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin"]} allowAuthenticatedWithoutRole><PharmacyWhatsappSettings /></ProtectedRoute>} />
                <Route path="/pharmacie/notifications" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin", "pharmacy_manager", "pharmacy_accountant", "pharmacy_stock_manager"]} allowAuthenticatedWithoutRole><PharmacyNotifications /></ProtectedRoute>} />
                <Route path="/pharmacie/profile" element={<ProtectedRoute allowedRoles={["salon_admin", "pharmacy_admin", "pharmacy_manager", "pharmacy_accountant", "pharmacy_cashier", "pharmacy_stock_manager"]} allowAuthenticatedWithoutRole><ProfilePage /></ProtectedRoute>} />

                {/* Catch-all */}
                <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
            </BrowserRouter>
              </TooltipProvider>
            </AuthProvider>
            </ImpersonationProvider>
          </PricingProvider>
        </CurrencyProvider>
        </ColorThemeProvider>
      </ThemeProvider>
    </QueryClientProvider>
    <Suspense fallback={null}>
      <OfflineBanner />
      <PWAInstallPrompt />
    </Suspense>
  </ErrorBoundary>
);

export default App;
