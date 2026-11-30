// ============================================================================
// Mga menu ng sidebar. Isang lugar lang — ginagamit ng MainLayout (display) at
// ng router guard (access). Ang `key` ang sine-save sa User.enabledMenus at
// tinitingnan din ng backend (requireMenu).
//
//   always:    nakikita ng lahat ng tenant users (hindi kailangang i-enable)
//   adminOnly: ADMIN lang
// ============================================================================

export const STAFF_MENUS = [
  { key: "dashboard", path: "/dashboard", icon: "bi-speedometer2", label: "Dashboard", always: true },
  { key: "pos", path: "/pos", icon: "bi-cart-plus", label: "Bagong Benta" },
  { key: "pos", path: "/sales", icon: "bi-receipt-cutoff", label: "Mga Benta" },
  // rider: nakikita ng RIDER; needsDelivery: kapag naka-on ang delivery sa Settings
  { key: "pos", path: "/deliveries", icon: "bi-truck", label: "Mga Delivery", rider: true, needsDelivery: true },
  { key: "customers", path: "/customers", icon: "bi-people", label: "Customers & Utang" },
  { key: "customers", path: "/tracking", icon: "bi-graph-up-arrow", label: "Customer Tracking" },
  { key: "customers", path: "/follow-up", icon: "bi-telephone-outbound", label: "Follow-up" },
  { key: "customers", path: "/deposits", icon: "bi-safe", label: "Deposits" },
  { key: "customers", path: "/installments", icon: "bi-calendar2-check", label: "Hulugan", needsInstallment: true },
  { key: "inventory", path: "/inventory", icon: "bi-box-seam", label: "Inventory" },
  { key: "inventory", path: "/safety", icon: "bi-shield-check", label: "Safety Log" },
];

// Mga menu na pwedeng i-enable sa STAFF/RIDER (tugma sa MENU_KEYS ng backend)
export const ASSIGNABLE_MENUS = [
  { key: "pos", label: "POS (Bagong Benta + Mga Benta)" },
  { key: "customers", label: "Customers, Utang, Follow-up, Deposits" },
  { key: "inventory", label: "Inventory (tanggap ng stock) + Safety Log" },
];

export const ADMIN_MENUS = [
  { key: "reports", path: "/reports", icon: "bi-graph-up", label: "Reports", adminOnly: true },
  { key: "remittances", path: "/remittances", icon: "bi-cash-coin", label: "Rider Remittance", adminOnly: true, needsDelivery: true },
  { key: "users", path: "/users", icon: "bi-person-gear", label: "Manage Users", adminOnly: true },
  { key: "purchases", path: "/purchases", icon: "bi-bag-check", label: "Pagbili (PO)", adminOnly: true },
  { key: "pricing", path: "/pricing", icon: "bi-tags", label: "Products & Pricing", adminOnly: true },
  { key: "settings", path: "/settings", icon: "bi-gear", label: "Settings", adminOnly: true },
];

export const ALL_MENUS = [...STAFF_MENUS, ...ADMIN_MENUS];

export const menuByKey = (key) => ALL_MENUS.find((m) => m.key === key);
// Para sa route guard: eksaktong path muna (hal. /deliveries na pwede sa rider)
export const menuForRoute = (path, key) => ALL_MENUS.find((m) => m.path === path) || menuByKey(key);
