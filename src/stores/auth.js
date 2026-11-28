import { defineStore } from "pinia";
import { ref, computed } from "vue";
import api, { API_URL } from "../services/api.js";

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
  const settings = computed(() => user.value?.settings || {});

  // ADMIN = lahat ng menu; STAFF/RIDER = enabledMenus lang (+ mga laging bukas)
  const canSeeMenu = (menu) => {
    if (!menu) return false;
    if (menu.needsDelivery && !user.value?.settings?.enableDelivery) return false;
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

  // Linisin ang lumang session sa pagbukas ng app (lampas na sa 3 AM)
  if (token.value && isExpired.value) clearSession();

  return {
    token, user, expiresAt,
    isAuthenticated, isExpired, role, username, fullName,
    isSuperAdmin, isAdmin, isStaff, isRider,
    enabledMenus, tenant, slug, businessName, settings,
    canSeeMenu, login, refreshMe, logout, beaconLogout, clearSession,
  };
});
