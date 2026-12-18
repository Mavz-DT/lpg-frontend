import { createRouter, createWebHistory } from "vue-router";
import { useAuthStore } from "../stores/auth.js";
import { menuForRoute } from "../menus.js";

import LoginView from "../views/auth/LoginView.vue";
import MainLayout from "../views/layouts/MainLayout.vue";
import DashboardView from "../views/admin/DashboardView.vue";

const routes = [
  { path: "/login", name: "login", component: LoginView, meta: { guest: true } },
  { path: "/register", name: "register", component: () => import("../views/auth/RegisterView.vue"), meta: { guest: true } },

  // Tenant pages — nasa loob ng MainLayout (sidebar)
  {
    path: "/",
    component: MainLayout,
    meta: { requiresAuth: true, tenantOnly: true },
    children: [
      { path: "", redirect: { name: "dashboard" } },
      { path: "dashboard", name: "dashboard", component: DashboardView, meta: { menu: "dashboard" } },
      { path: "pos", name: "pos", component: () => import("../views/staff/PosView.vue"), meta: { menu: "pos" } },
      { path: "sales", name: "sales", component: () => import("../views/staff/SalesView.vue"), meta: { menu: "pos" } },
      { path: "cash-count", name: "cash-count", component: () => import("../views/staff/CashCountView.vue"), meta: { menu: "pos" } },
      { path: "customers", name: "customers", component: () => import("../views/staff/CustomersView.vue"), meta: { menu: "customers" } },
      { path: "customers/:id", name: "customer", component: () => import("../views/staff/CustomerDetailView.vue"), meta: { menu: "customers" } },
      { path: "tracking", name: "tracking", component: () => import("../views/staff/TrackingView.vue"), meta: { menu: "customers" } },
      { path: "expenses", name: "expenses", component: () => import("../views/staff/ExpensesView.vue"), meta: { menu: "expenses" } },
      { path: "maintenance", name: "maintenance", component: () => import("../views/staff/MaintenanceView.vue"), meta: { menu: "maintenance" } },
      { path: "attendance", name: "attendance", component: () => import("../views/staff/AttendanceView.vue"), meta: { menu: "attendance" } },
      { path: "employees", name: "employees", component: () => import("../views/admin/EmployeesView.vue"), meta: { menu: "employees" } },
      { path: "employees/:id", name: "employee", component: () => import("../views/admin/EmployeeDetailView.vue"), meta: { menu: "employees" } },
      { path: "salary", name: "salary", component: () => import("../views/admin/SalaryView.vue"), meta: { menu: "salary" } },
      { path: "loans", name: "loans", component: () => import("../views/admin/LoansView.vue"), meta: { menu: "loans" } },
      { path: "my-attendance", name: "my-attendance", component: () => import("../views/staff/MyPayrollView.vue"), meta: { menu: "mypay" } },
      { path: "my-payslips", name: "my-payslips", component: () => import("../views/staff/MyPayrollView.vue"), meta: { menu: "mypay" } },
      { path: "my-loans", name: "my-loans", component: () => import("../views/staff/MyPayrollView.vue"), meta: { menu: "mypay" } },
      { path: "reminders", name: "reminders", component: () => import("../views/staff/RemindersView.vue"), meta: { menu: "reminders" } },
      { path: "backup", name: "backup", component: () => import("../views/admin/BackupView.vue"), meta: { menu: "backup" } },
      { path: "bills", name: "bills", component: () => import("../views/admin/BillsView.vue"), meta: { menu: "bills" } },
      { path: "unsettled", name: "unsettled", component: () => import("../views/staff/UnsettledView.vue"), meta: { menu: "customers" } },
      { path: "driver-locator", name: "driver-locator", component: () => import("../views/staff/DriverLocatorView.vue"), meta: { menu: "pos" } },
      { path: "delivery-map", name: "delivery-map", component: () => import("../views/staff/DeliveryMapView.vue"), meta: { menu: "customers" } },
      { path: "follow-up", name: "follow-up", component: () => import("../views/staff/FollowUpView.vue"), meta: { menu: "customers" } },
      { path: "installments", name: "installments", component: () => import("../views/staff/InstallmentsView.vue"), meta: { menu: "customers" } },
      { path: "giveaways", name: "giveaways", component: () => import("../views/staff/GiveawaysView.vue"), meta: { menu: "customers" } },
      { path: "deposits", name: "deposits", component: () => import("../views/staff/DepositsView.vue"), meta: { menu: "customers" } },
      { path: "deliveries", name: "deliveries", component: () => import("../views/staff/DeliveriesView.vue"), meta: { menu: "pos" } },
      { path: "remittances", name: "remittances", component: () => import("../views/admin/RemittancesView.vue"), meta: { menu: "remittances" } },
      { path: "reports", name: "reports", component: () => import("../views/admin/ReportsView.vue"), meta: { menu: "reports" } },
      { path: "setup", name: "setup", component: () => import("../views/admin/SetupWizardView.vue"), meta: { menu: "settings" } },
      { path: "audit", name: "audit", component: () => import("../views/admin/AuditTrailView.vue"), meta: { menu: "reports" } },
      { path: "branches", name: "branches", component: () => import("../views/admin/BranchesView.vue"), meta: { menu: "branches" } },
      { path: "users", name: "users", component: () => import("../views/admin/UsersView.vue"), meta: { menu: "users" } },
      { path: "safety", name: "safety", component: () => import("../views/staff/SafetyView.vue"), meta: { menu: "inventory" } },
      { path: "inventory", name: "inventory", component: () => import("../views/staff/InventoryView.vue"), meta: { menu: "inventory" } },
      { path: "purchases", name: "purchases", component: () => import("../views/admin/PurchasesView.vue"), meta: { menu: "purchases" } },
      { path: "pricing", name: "pricing", component: () => import("../views/admin/PricingView.vue"), meta: { menu: "pricing" } },
      { path: "settings", name: "settings", component: () => import("../views/admin/SettingsView.vue"), meta: { menu: "settings" } },
      { path: "summary-calculations", name: "summary-calculations", component: () => import("../views/admin/SummaryCalculationsView.vue"), meta: { menu: "summary-calculations" } },
      // Link na nasa QR label (<app>/scan?code=ACC-0007): Admin → Products & Pricing; iba → POS (idadagdag sa order)
      {
        path: "scan",
        name: "scan",
        redirect: (to) => {
          const auth = useAuthStore();
          const scan = typeof to.query.code === "string" ? to.query.code : "";
          if (!scan) return { name: "dashboard" };
          return { name: auth.isAdmin ? "pricing" : "pos", query: { scan } };
        },
      },
      { path: "billing", name: "billing", component: () => import("../views/admin/BillingView.vue"), meta: { menu: "billing" } },
    ],
  },

  // SuperAdmin — sariling full-page layout (lazy, hindi kailangan ng tenants)
  {
    path: "/superadmin",
    name: "superadmin",
    component: () => import("../views/superadmin/SuperAdminView.vue"),
    meta: { requiresAuth: true, superAdminOnly: true },
  },

  { path: "/:pathMatch(.*)*", redirect: "/" },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

const homeFor = (auth) => (auth.isSuperAdmin ? "/superadmin" : auth.isRider ? "/deliveries" : "/dashboard");

router.beforeEach((to) => {
  const auth = useAuthStore();
  if (auth.token && auth.isExpired) auth.clearSession();

  if (to.meta.guest) {
    return auth.isAuthenticated ? homeFor(auth) : true;
  }
  if (to.matched.some((r) => r.meta.requiresAuth) && !auth.isAuthenticated) {
    return { name: "login", query: to.fullPath !== "/" ? { redirect: to.fullPath } : {} };
  }
  if (to.matched.some((r) => r.meta.superAdminOnly) && !auth.isSuperAdmin) return homeFor(auth);
  if (to.matched.some((r) => r.meta.tenantOnly) && auth.isSuperAdmin) return "/superadmin";

  // Billing lock (expired na subscription, gaya ng WRS): Billing page lang
  if (auth.billingLocked && !auth.isSuperAdmin) return to.path === "/billing" ? true : "/billing";

  // Bagong account (ADMIN): Setup Wizard muna (pwedeng "Gagawin ko mamaya"); hindi habang naka-impersonate
  if (auth.isAdmin && auth.tenant?.setupPending && !auth.impersonating && to.path !== "/setup" && to.path !== "/billing") return "/setup";

  // Per-menu access (frontend-hide; may sariling role guard ang backend)
  const menuKey = to.meta.menu;
  if (menuKey && !auth.canSeeMenu(menuForRoute(to.path, menuKey))) {
    const home = homeFor(auth);
    return to.path === home ? true : home;
  }
  return true;
});

export default router;
