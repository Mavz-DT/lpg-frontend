// ============================================================================
// Mga menu ng sidebar. Isang lugar lang — ginagamit ng MainLayout (display) at
// ng router guard (access). Ang `key` ang sine-save sa User.enabledMenus at
// tinitingnan din ng backend (requireMenu).
//
//   always:    nakikita ng lahat ng tenant users (hindi kailangang i-enable)
//   adminOnly: ADMIN lang
// ============================================================================

export const STAFF_MENUS = [
  // Pangalan at pagkakasunod ay gaya ng online WRS (para pamilyar agad sa WRS users)
  { key: "dashboard", path: "/dashboard", icon: "bi-speedometer2", label: "Dashboard", always: true },
  { key: "pos", path: "/pos", icon: "bi-cart-check", label: "Daily Sales" },
  { key: "pos", path: "/sales", icon: "bi-receipt-cutoff", label: "Sales Record" },
  { key: "pos", path: "/cash-count", icon: "bi-calculator", label: "Cash Count" },
  // rider: nakikita ng RIDER; needsDelivery: kapag naka-on ang delivery sa Settings
  { key: "pos", path: "/deliveries", icon: "bi-truck-flatbed", label: "Delivery Details", rider: true, needsDelivery: true },
  { key: "expenses", path: "/expenses", icon: "bi-cash-stack", label: "Daily Expenses" },
  { key: "maintenance", path: "/maintenance", icon: "bi-tools", label: "Maintenance" },
  { key: "attendance", path: "/attendance", icon: "bi-person-check", label: "Attendance" },
  { key: "customers", path: "/unsettled", icon: "bi-exclamation-circle", label: "Unsettled Sales" },
  { key: "customers", path: "/customers", icon: "bi-person-lines-fill", label: "Customers" },
  { key: "customers", path: "/tracking", icon: "bi-graph-up-arrow", label: "Customer Tracking" },
  { key: "customers", path: "/follow-up", icon: "bi-telephone-outbound", label: "Follow-up" },
  { key: "customers", path: "/deposits", icon: "bi-safe", label: "Deposits" },
  { key: "customers", path: "/installments", icon: "bi-calendar2-check", label: "Hulugan", needsInstallment: true },
  { key: "customers", path: "/giveaways", icon: "bi-gift", label: "Giveaways", needsGiveaway: true },
  { key: "inventory", path: "/inventory", icon: "bi-box-seam", label: "Inventory" },
  { key: "inventory", path: "/safety", icon: "bi-shield-check", label: "Safety Log" },
  { key: "customers", path: "/delivery-map", icon: "bi-map", label: "Delivery Map", rider: true },
  { key: "pos", path: "/driver-locator", icon: "bi-geo-alt", label: "Driver Locator", needsDelivery: true },
  { key: "reminders", path: "/reminders", icon: "bi-megaphone", label: "Reminders", always: true, rider: true },
  // needsEmployee: para sa STAFF/RIDER na naka-link sa isang empleyado (gaya ng WRS employee pages)
  { key: "mypay", path: "/my-attendance", icon: "bi-calendar-check", label: "My Attendance", always: true, rider: true, needsEmployee: true },
  { key: "mypay", path: "/my-payslips", icon: "bi-wallet2", label: "My Payslips", always: true, rider: true, needsEmployee: true },
  { key: "mypay", path: "/my-loans", icon: "bi-cash-coin", label: "My Loans", always: true, rider: true, needsEmployee: true },
];

// Mga menu na pwedeng i-enable sa STAFF/RIDER (tugma sa MENU_KEYS ng backend)
export const ASSIGNABLE_MENUS = [
  { key: "pos", label: "POS (Daily Sales + Sales Record + Delivery Details)" },
  { key: "customers", label: "Customers, Unsettled Sales, Follow-up, Deposits, Delivery Map" },
  { key: "inventory", label: "Inventory (tanggap ng stock) + Safety Log" },
  { key: "expenses", label: "Daily Expenses (ngayong araw lang)" },
  { key: "maintenance", label: "Maintenance (ngayong araw lang)" },
  { key: "attendance", label: "Attendance (mag-mark ngayong araw)" },
];

export const ADMIN_MENUS = [
  { key: "backup", path: "/backup", icon: "bi-cloud-download", label: "Data Backup", adminOnly: true },
  { key: "employees", path: "/employees", icon: "bi-people", label: "Employees", adminOnly: true },
  { key: "salary", path: "/salary", icon: "bi-table", label: "Salary Table", adminOnly: true },
  { key: "loans", path: "/loans", icon: "bi-cash-coin", label: "Loans & Advances", adminOnly: true },
  { key: "bills", path: "/bills", icon: "bi-receipt", label: "Monthly Bills", adminOnly: true },
  { key: "reports", path: "/reports", icon: "bi-bar-chart-line", label: "Reports", adminOnly: true },
  { key: "reports", path: "/audit", icon: "bi-shield-exclamation", label: "Audit Trail", adminOnly: true },
  { key: "purchases", path: "/purchases", icon: "bi-bag-check", label: "Purchase Orders", adminOnly: true },
  { key: "pricing", path: "/pricing", icon: "bi-tags", label: "Products & Pricing", adminOnly: true },
  { key: "remittances", path: "/remittances", icon: "bi-cash-coin", label: "Rider Remittance", adminOnly: true, needsDelivery: true },
  { key: "users", path: "/users", icon: "bi-person-gear", label: "Manage Users", adminOnly: true },
  { key: "branches", path: "/branches", icon: "bi-diagram-3", label: "Mga Branch", adminOnly: true },
  { key: "settings", path: "/settings", icon: "bi-gear", label: "Settings", adminOnly: true },
  { key: "summary-calculations", path: "/summary-calculations", icon: "bi-calculator", label: "Summary Calculations", adminOnly: true },
  { key: "billing", path: "/billing", icon: "bi-credit-card", label: "Billing", adminOnly: true },
];

export const ALL_MENUS = [...STAFF_MENUS, ...ADMIN_MENUS];

export const menuByKey = (key) => ALL_MENUS.find((m) => m.key === key);
// Para sa route guard: eksaktong path muna (hal. /deliveries na pwede sa rider)
export const menuForRoute = (path, key) => ALL_MENUS.find((m) => m.path === path) || menuByKey(key);
