// ============================================================================
// Mga menu ng sidebar. Isang lugar lang — ginagamit ng MainLayout (display) at
// ng router guard (access). Ang `key` ang sine-save sa User.enabledMenus.
//
//   always:    nakikita ng lahat ng tenant users (hindi kailangang i-enable)
//   adminOnly: ADMIN lang
//
// Idadagdag ang ibang menu kada phase (POS, Inventory, Customers, ...).
// ============================================================================

export const STAFF_MENUS = [
  { key: "dashboard", path: "/dashboard", icon: "bi-speedometer2", label: "Dashboard", always: true },
];

export const ADMIN_MENUS = [];

export const ALL_MENUS = [...STAFF_MENUS, ...ADMIN_MENUS];

export const menuByKey = (key) => ALL_MENUS.find((m) => m.key === key);
