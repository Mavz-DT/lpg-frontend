import { defineStore } from "pinia";
import { ref, computed } from "vue";
import api, { API_URL } from "../services/api.js";
import { DELIVERY_FEATURE } from "../config/features.js";

const KEYS = ["token", "user", "expiresAt"];

const readUser = () => {
  try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; }
};

export const useAuthStore = defineStore("auth", () => {
  // Persistent sa localStorage para hindi mawala sa refresh
  const token = ref(localStorage.getItem("token") || "");
  const user = ref(readUser());
  const expiresAt = ref(localStorage.getItem("expiresAt") || "");

  const isExpired = computed(() => !expiresAt.value || Date.now() >= new Date(expiresAt.value).getTime());
  const isAuthenticated = computed(() => !!token.value && !!user.value && !isExpired.value);
  const role = computed(() => user.value?.role || null);
  const username = computed(() => user.value?.username || "");
  const fullName = computed(() => user.value?.fullName || "");
  const isSuperAdmin = computed(() => role.value === "SUPER_ADMIN");
  const isAdmin = computed(() => role.value === "ADMIN");
  const isStaff = computed(() => role.value === "STAFF");
  const isRider = computed(() => role.value === "RIDER");
  const enabledMenus = computed(() => user.value?.enabledMenus || []);
  const tenant = computed(() => user.value?.tenant || null);
  const slug = computed(() => tenant.value?.slug || "");
  const businessName = computed(() => tenant.value?.businessName || "");
  // Naka-tagong feature (config/features.js) → laging OFF kahit naka-ON sa database
  const settings = computed(() => {
    const s = user.value?.settings || {};
    return DELIVERY_FEATURE ? s : { ...s, enableDelivery: false, enableScheduledDelivery: false };
  });
  // Header/footer ng lahat ng resibo (Settings → Resibo). Blangkong pangalan = registered name.
  const receiptInfo = computed(() => ({
    businessName: settings.value.receiptName || businessName.value,
    address: tenant.value?.address || "",
    contactNumber: tenant.value?.contactNumber || "",
    footer: settings.value.receiptFooter || "",
  }));
  // Expired na subscription → Billing page lang (hindi naka-lock ang SuperAdmin na nag-iimpersonate)
  const billingLocked = computed(() => !!tenant.value?.subscriptionLocked && !impersonating.value);
  const setBillingLocked = (on) => {
    if (!user.value?.tenant || !!user.value.tenant.subscriptionLocked === !!on) return;
    user.value = { ...user.value, tenant: { ...user.value.tenant, subscriptionLocked: !!on } };
    localStorage.setItem("user", JSON.stringify(user.value));
  };

  // ADMIN = lahat ng menu; STAFF/RIDER = enabledMenus lang (+ mga laging bukas)
  const canSeeMenu = (menu) => {
    if (!menu) return false;
    if (billingLocked.value) return menu.key === "billing" && isAdmin.value;
    if (menu.needsDelivery && !settings.value.enableDelivery) return false;
    if (menu.needsInstallment && !user.value?.settings?.enableInstallment) return false;
    if (menu.needsGiveaway && !user.value?.settings?.enableGiveaways) return false;
    if (menu.needsEmployee && !user.value?.hasEmployee) return false;
    // RIDER: ang mga menu na para sa rider lang
    if (isRider.value) return !!menu.rider;
    if (menu.adminOnly) return isAdmin.value;
    if (isAdmin.value || menu.always) return true;
    return enabledMenus.value.includes(menu.key);
  };

  const setSession = (data) => {
    token.value = data.token;
    user.value = data.user;
    expiresAt.value = data.expiresAt;
    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));
    localStorage.setItem("expiresAt", data.expiresAt);
  };

  const clearSession = () => {
    token.value = "";
    user.value = null;
    expiresAt.value = "";
    KEYS.forEach((k) => localStorage.removeItem(k));
  };

  // { slug, username, password } — slug = Business ID (blangko para sa SUPER_ADMIN)
  const login = async ({ slug: businessId, username: uname, password }) => {
    const { data } = await api.post("/auth/login", {
      businessId: (businessId || "").toLowerCase().trim(),
      username: (uname || "").toLowerCase().trim(),
      password,
    });
    setSession(data);
    return data.user;
  };

  // ===== Multi-branch =====
  // { isBranch, mainName, canSwitch, current, list[] } — null kapag walang branch
  const branches = computed(() => user.value?.branches || null);
  // Lumipat sa main o branch: bagong token (iisang login ng ADMIN ng main)
  const switchBranch = async (tenantId) => {
    const { data } = await api.post("/branches/switch", { tenantId });
    // Iisang tao ang main ADMIN at linked user ng branch — huwag nang ulitin ang welcome tour
    const prev = user.value?.id;
    if (prev && localStorage.getItem(`lpgTourDone:${prev}`)) localStorage.setItem(`lpgTourDone:${data.user.id}`, "1");
    setSession(data);
    return data.user;
  };

  // I-refresh ang user/tenant/settings mula sa server
  const refreshMe = async () => {
    const { data } = await api.get("/auth/me");
    user.value = data.user;
    localStorage.setItem("user", JSON.stringify(data.user));
  };

  // type: "LOGOUT" | "AUTO_LOGOUT" — tina-tag sa ActivityLog bago linisin
  const logout = async (type = "LOGOUT") => {
    const t = token.value || localStorage.getItem("token");
    clearSession();
    ["sa_token", "sa_user", "sa_expiresAt", "impersonating"].forEach((k) => localStorage.removeItem(k));
    impersonating.value = null;
    if (t) {
      try { await api.post("/auth/logout-session", { token: t, type }); } catch { /* ok lang */ }
    }
  };

  // Para sa tab close (navigator.sendBeacon) — text/plain para walang CORS preflight
  const beaconLogout = (type = "AUTO_LOGOUT") => {
    const t = localStorage.getItem("token");
    if (!t || !navigator.sendBeacon) return;
    navigator.sendBeacon(
      `${API_URL}/auth/logout-session`,
      new Blob([JSON.stringify({ token: t, type })], { type: "text/plain" })
    );
  };

  // ===== Impersonation ("View as", ✅ Phase 6a) =====
  // Naka-backup ang session ng SuperAdmin habang naka-impersonate; ibinabalik sa "Bumalik".
  const SA_KEYS = { token: "sa_token", user: "sa_user", expiresAt: "sa_expiresAt" };
  const readImp = () => { try { return JSON.parse(localStorage.getItem("impersonating") || "null"); } catch { return null; } };
  const impersonating = ref(readImp());

  const startImpersonation = (data) => {
    localStorage.setItem(SA_KEYS.token, token.value);
    localStorage.setItem(SA_KEYS.user, JSON.stringify(user.value));
    localStorage.setItem(SA_KEYS.expiresAt, expiresAt.value);
    const info = { businessName: data.user.tenant?.businessName, username: data.user.username, role: data.user.role, by: data.user.impersonatedBy };
    localStorage.setItem("impersonating", JSON.stringify(info));
    impersonating.value = info;
    setSession(data);
  };
  // Ibalik ang session ng SuperAdmin. false kapag wala nang (o expired na) SA session.
  const stopImpersonation = () => {
    const t = localStorage.getItem(SA_KEYS.token);
    const u = localStorage.getItem(SA_KEYS.user);
    const e = localStorage.getItem(SA_KEYS.expiresAt);
    Object.values(SA_KEYS).forEach((k) => localStorage.removeItem(k));
    localStorage.removeItem("impersonating");
    impersonating.value = null;
    if (!t || !e || Date.now() >= new Date(e).getTime()) { clearSession(); return false; }
    setSession({ token: t, user: JSON.parse(u), expiresAt: e });
    return true;
  };

  // Linisin ang lumang session sa pagbukas ng app (lampas na sa 3 AM)
  if (token.value && isExpired.value) {
    if (impersonating.value) stopImpersonation();
    else clearSession();
  }

  return {
    token, user, expiresAt,
    isAuthenticated, isExpired, role, username, fullName,
    isSuperAdmin, isAdmin, isStaff, isRider,
    enabledMenus, tenant, slug, businessName, settings, receiptInfo, billingLocked, setBillingLocked,
    canSeeMenu, login, refreshMe, logout, beaconLogout, clearSession, branches, switchBranch,
    impersonating, startImpersonation, stopImpersonation,
  };
});
