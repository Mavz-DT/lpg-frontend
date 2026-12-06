<script setup>
import { ref, computed, watch, onUnmounted } from "vue";
import { useRouter } from "vue-router";
import api from "./services/api.js";
import { useAuthStore } from "./stores/auth.js";
import { sessionState } from "./utils/sessionState.js";
import { startSessionScheduler, stopSessionScheduler } from "./utils/sessionScheduler.js";
import { needRefresh, updateApp, dismissUpdate, clearAppCaches } from "./pwa.js";

const auth = useAuthStore();
const router = useRouter();

// 3:00 AM PHT auto-logout (o 1 oras para sa impersonation → balik sa SuperAdmin)
watch(
  () => (auth.isAuthenticated ? auth.expiresAt : ""),
  (exp) => {
    if (!exp) return stopSessionScheduler();
    startSessionScheduler(exp, async () => {
      if (auth.impersonating) {
        window.location.href = auth.stopImpersonation() ? "/superadmin" : "/login";
        return;
      }
      await auth.logout("AUTO_LOGOUT");
      await clearAppCaches(); // sariwang code sa bagong araw (gaya ng Laundry)
      window.location.href = "/login?reason=3am";
    });
  },
  { immediate: true }
);
onUnmounted(stopSessionScheduler);

async function relogin() {
  sessionState.expired = false;
  sessionState.suspended = false;
  if (auth.impersonating) {
    window.location.href = auth.stopImpersonation() ? "/superadmin" : "/login";
    return;
  }
  await auth.logout("LOGOUT");
  await clearAppCaches();
  window.location.href = "/login";
}

// ===== Forced notice + announcements mula sa SuperAdmin (✅ Phase 6a) — poll kada 60s =====
const forced = ref("");
const announcements = ref([]);
const readDismissed = () => { try { return JSON.parse(localStorage.getItem("dismissedAnnouncements") || "[]"); } catch { return []; } };
const dismissed = ref(readDismissed());
const visibleAnn = computed(() => announcements.value.filter((a) => !dismissed.value.includes(a._id)));
const ANN = {
  INFO: { cls: "alert-info", icon: "bi-info-circle-fill" },
  WARNING: { cls: "alert-warning", icon: "bi-exclamation-triangle-fill" },
  MAINTENANCE: { cls: "alert-secondary", icon: "bi-tools" },
  URGENT: { cls: "alert-danger", icon: "bi-exclamation-octagon-fill" },
  UPDATE: { cls: "alert-primary", icon: "bi-arrow-up-circle-fill" },
};
const isTenantUser = computed(() => auth.isAuthenticated && !!auth.tenant);
let noticeTimer = null;
async function checkNotice() {
  if (!isTenantUser.value || document.visibilityState !== "visible") return;
  try {
    const { data } = await api.get("/notice");
    forced.value = auth.impersonating ? "" : data.forcedMessage; // ang SuperAdmin mismo ang nagpadala
    announcements.value = data.announcements;
    applyBilling(data.billing);
  } catch { /* hayaan */ }
}
// ===== Subscription (gaya ng WRS): reminder 3 araw bago + billing lock pagka-expire =====
const reminder = ref("");
const todayStamp = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
function applyBilling(b) {
  if (!b || auth.impersonating) { reminder.value = ""; return; }
  if (b.type === "BILLING_LOCK") {
    reminder.value = "";
    auth.setBillingLocked(true);
    if (router.currentRoute.value.path !== "/billing") router.push("/billing");
    return;
  }
  // Na-verify na ang bayad (o binuksan ng SuperAdmin) → buksan ulit ang app
  if (auth.billingLocked) auth.setBillingLocked(false);
  reminder.value = b.type === "REMINDER" && localStorage.getItem("reminderDismissed") !== todayStamp() ? b.message : "";
}
function dismissReminder() {
  localStorage.setItem("reminderDismissed", todayStamp());
  reminder.value = "";
}
// 402 mula sa API habang ginagamit ang app → diretso sa Billing
watch(() => sessionState.billingLocked, (on) => {
  if (!on) return;
  sessionState.billingLocked = false;
  auth.setBillingLocked(true);
  if (router.currentRoute.value.path !== "/billing") router.push("/billing");
});

function dismiss(a) {
  dismissed.value = [...dismissed.value, a._id].slice(-50);
  try { localStorage.setItem("dismissedAnnouncements", JSON.stringify(dismissed.value)); } catch { /* ok */ }
}
const reloadPage = () => window.location.reload();
async function closeForced() {
  // Ayon sa disenyo (gaya ng Laundry): mala-logout kapag isinara ang forced notice
  forced.value = "";
  await auth.logout("LOGOUT");
  window.location.href = "/login";
}
watch(isTenantUser, (on) => {
  clearInterval(noticeTimer);
  if (!on) { forced.value = ""; announcements.value = []; reminder.value = ""; return; }
  checkNotice();
  noticeTimer = setInterval(checkNotice, 60000);
}, { immediate: true });
onUnmounted(() => clearInterval(noticeTimer));
</script>

<template>
  <!-- Subscription reminder (closeable; balik bukas) + announcements -->
  <div v-if="reminder || visibleAnn.length" class="announce-wrap">
    <div v-if="reminder" class="alert alert-warning d-flex align-items-start gap-2 py-2 px-3 mb-1 shadow-sm">
      <i class="bi bi-alarm mt-1"></i>
      <div class="small flex-grow-1">
        {{ reminder }}
        <router-link v-if="auth.isAdmin" to="/billing" class="fw-semibold ms-1" @click="dismissReminder">Pumunta sa Billing</router-link>
      </div>
      <button type="button" class="btn-close small" aria-label="Isara" @click="dismissReminder"></button>
    </div>
    <!-- Announcements (maaaring i-dismiss) -->
    <div v-for="a in visibleAnn" :key="a._id" class="alert d-flex align-items-start gap-2 py-2 px-3 mb-1 shadow-sm" :class="ANN[a.type]?.cls">
      <i :class="['bi', ANN[a.type]?.icon, 'mt-1']"></i>
      <div class="small flex-grow-1">
        <strong>{{ a.title }}</strong>
        <div v-if="a.body" class="mb-0" style="white-space: pre-line;">{{ a.body }}</div>
        <button v-if="a.type === 'UPDATE'" class="btn btn-sm btn-primary mt-1" @click="dismiss(a); reloadPage()">I-refresh ngayon</button>
      </div>
      <button type="button" class="btn-close small" aria-label="Isara" @click="dismiss(a)"></button>
    </div>
  </div>

  <router-view />

  <!-- PWA update prompt (bagong deploy) -->
  <div v-if="needRefresh" class="pwa-update-toast shadow-lg">
    <div class="d-flex align-items-center gap-2">
      <i class="bi bi-arrow-repeat fs-5 text-primary"></i>
      <div class="flex-grow-1 small">May bagong bersyon ng app.</div>
      <button class="btn btn-sm btn-primary" @click="updateApp">Update</button>
      <button class="btn btn-sm btn-link text-muted p-0 ms-1" @click="dismissUpdate">Mamaya</button>
    </div>
  </div>

  <!-- Forced notice (full-screen; mala-logout kapag isinara) -->
  <div v-if="forced" class="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
    style="background: rgba(0,0,0,0.7); backdrop-filter: blur(4px); z-index: 10002;">
    <div class="card border-0 shadow-lg rounded-4" style="max-width: 440px; width: 100%;">
      <div class="card-body text-center p-4">
        <div class="mb-3" style="font-size: 2.5rem;">📢</div>
        <h6 class="fw-bold mb-3">Mensahe mula sa Support</h6>
        <p class="small mb-4" style="white-space: pre-line;">{{ forced }}</p>
        <button class="btn btn-primary w-100 fw-semibold" @click="closeForced">Naiintindihan ko</button>
        <div class="form-text mt-2">Mala-logout ka pagkatapos.</div>
      </div>
    </div>
  </div>

  <!-- Re-login banner (expired / revoked na session) -->
  <div v-if="sessionState.expired && !sessionState.suspended"
    class="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
    style="background: rgba(0,0,0,0.6); backdrop-filter: blur(4px); z-index: 10000;">
    <div class="card border-0 shadow-lg rounded-4" style="max-width: 400px; width: 90%;">
      <div class="card-body text-center p-4">
        <div class="mb-3" style="font-size: 2.5rem;">🔄</div>
        <h6 class="fw-bold mb-2">Kailangan Mag-re-login</h6>
        <p class="small text-muted mb-4">
          Nag-expire na ang session mo. Mag-login ulit para magpatuloy.
        </p>
        <button class="btn btn-primary w-100 fw-semibold py-2" @click="relogin">
          <i class="bi bi-box-arrow-right me-2"></i>Log out &amp; Re-login
        </button>
      </div>
    </div>
  </div>

  <!-- Lock overlay (na-suspend ang tenant) -->
  <div v-if="sessionState.suspended"
    class="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
    style="background: rgba(0,0,0,0.7); backdrop-filter: blur(4px); z-index: 10001;">
    <div class="card border-0 shadow-lg rounded-4" style="max-width: 400px; width: 100%;">
      <div class="card-body text-center p-4">
        <div class="mb-3" style="font-size: 2.5rem;">🔒</div>
        <h6 class="fw-bold mb-2">Naka-hold ang Account</h6>
        <p class="small text-muted mb-4">{{ sessionState.message }}</p>
        <button class="btn btn-outline-secondary w-100 fw-semibold py-2" @click="relogin">
          <i class="bi bi-box-arrow-left me-2"></i>Logout
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pwa-update-toast { position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%); z-index: 1085; background: #fff; border: 1px solid #dee2e6; border-radius: 12px; padding: 10px 14px; width: 420px; max-width: 92%; }
.announce-wrap { position: fixed; top: 8px; left: 50%; transform: translateX(-50%); z-index: 1090; width: min(560px, calc(100% - 16px)); }
</style>
