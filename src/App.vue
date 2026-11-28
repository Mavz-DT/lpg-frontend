<script setup>
import { watch, onUnmounted } from "vue";
import { useAuthStore } from "./stores/auth.js";
import { sessionState } from "./utils/sessionState.js";
import { startSessionScheduler, stopSessionScheduler } from "./utils/sessionScheduler.js";

const auth = useAuthStore();

// 3:00 AM PHT auto-logout — sinisimulan tuwing may bagong session
watch(
  () => (auth.isAuthenticated ? auth.expiresAt : ""),
  (exp) => {
    if (!exp) return stopSessionScheduler();
    startSessionScheduler(exp, async () => {
      await auth.logout("AUTO_LOGOUT");
      window.location.href = "/login?reason=3am";
    });
  },
  { immediate: true }
);
onUnmounted(stopSessionScheduler);

async function relogin() {
  sessionState.expired = false;
  sessionState.suspended = false;
  await auth.logout("LOGOUT");
  window.location.href = "/login";
}
</script>

<template>
  <router-view />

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
