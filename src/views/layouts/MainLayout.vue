<script setup>
import { ref, watch, onMounted } from "vue";
import { useRoute } from "vue-router";
import { useAuthStore } from "../../stores/auth.js";
import SidebarNav from "../../components/SidebarNav.vue";
import BranchSwitcher from "../../components/BranchSwitcher.vue";
import ChangePasswordModal from "../../components/ChangePasswordModal.vue";
import HelpCenter from "../../components/HelpCenter.vue";
import { helpOpen, toggleHelp } from "../../composables/useHelp.js";
import OfflineStatus from "../../components/OfflineStatus.vue";
import { offline, startOfflineSync } from "../../offline/sync.js";
import InstallGuide from "../../components/InstallGuide.vue";
import { canInstall, manualInstall, installGuideOpen, onInstallClick } from "../../pwa.js";
import { formatLongDatePH } from "../../utils/phTime.js";
import { useRiderTracking } from "../../composables/useRiderTracking.js";
import { BRAND } from "../../config/brand.js";

const pwOpen = ref(false);

// ISANG <router-view> lang (responsive CSS). Sa Laundry, may hiwalay na mobile at
// desktop na router-view → dalawang beses nagla-load ang bawat page (doble ang API calls).
const route = useRoute();
const auth = useAuthStore();
const sidebarOpen = ref(false);
const today = formatLongDatePH();
const APP_TAGLINE = "LPG Retail & Distribution System";

watch(() => route.path, () => { sidebarOpen.value = false; });

function backToSuperAdmin() {
  window.location.href = auth.stopImpersonation() ? "/superadmin" : "/login";
}

async function logout() {
  if (auth.impersonating) return backToSuperAdmin();
  if (offline.pending && !confirm(`May ${offline.pending} offline na benta na hindi pa naipapadala. Mananatili ito sa device at ipapadala kapag nag-login ulit ka rito. Mag-logout pa rin?`)) return;
  await auth.logout("LOGOUT");
  window.location.href = "/login";
}

// I-refresh ang user/tenant/settings (hal. binago ng admin ang enabledMenus)
onMounted(() => {
  auth.refreshMe().catch(() => {});
  // Offline mode ng POS: kopya ng products/customers + pagpapadala ng offline na benta
  if (!auth.impersonating && auth.canSeeMenu({ key: "pos" })) startOfflineSync(auth);
});

// Driver Locator: ang rider ay nagbabahagi ng lokasyon habang may delivery na naka-OUT lang
const tracking = useRiderTracking();
</script>

<template>
  <div class="d-lg-flex min-vh-100 bg-light">
    <!-- Mobile top bar -->
    <nav class="navbar bg-primary px-3 py-2 sticky-top shadow-sm d-lg-none flex-nowrap" data-app-header>
      <div class="d-flex align-items-center gap-2 min-w-0">
        <button class="btn btn-sm btn-outline-light" aria-label="Menu" @click="sidebarOpen = !sidebarOpen">
          <i :class="sidebarOpen ? 'bi bi-x-lg' : 'bi bi-list'" style="font-size: 1.2rem;"></i>
        </button>
        <div class="min-w-0">
          <div class="text-white fw-bold lh-1 small text-truncate">
            <img :src="BRAND.logo" alt="" width="18" height="18" class="app-logo me-1" />{{ auth.businessName || "LPG Store" }}
          </div>
          <div class="text-white lh-1" style="font-size: 0.65rem; opacity: 0.8;">{{ APP_TAGLINE }}</div>
        </div>
      </div>
      <div class="ms-auto d-flex align-items-center gap-2">
        <button v-if="canInstall || manualInstall" class="btn btn-sm btn-light" aria-label="Install App" title="Install App" @click="onInstallClick"><i class="bi bi-download"></i></button>
        <OfflineStatus dark />
        <span class="badge bg-light text-primary d-none d-sm-inline" style="font-size: 0.65rem;">{{ auth.username }} · {{ auth.role }}</span>
        <button class="btn btn-sm" :class="helpOpen ? 'btn-light' : 'btn-outline-light'" aria-label="Tulong" title="Tulong" @click="toggleHelp">
          <i class="bi bi-question-lg"></i>
        </button>
        <button class="btn btn-sm btn-outline-light" aria-label="Logout" @click="logout">
          <i class="bi bi-box-arrow-left"></i>
        </button>
      </div>
    </nav>

    <!-- Backdrop (mobile) -->
    <div v-if="sidebarOpen" class="sidebar-backdrop d-lg-none" @click="sidebarOpen = false"></div>

    <!-- Sidebar: off-canvas sa mobile, nakapirmi sa desktop -->
    <aside class="sidebar bg-primary text-white d-flex flex-column shadow-lg" :class="{ open: sidebarOpen }">
      <div class="p-3 border-bottom border-primary-subtle">
        <div class="d-flex align-items-start justify-content-between">
          <div>
            <div class="fw-bold d-flex align-items-center"><img :src="BRAND.logo" alt="" width="24" height="24" class="app-logo me-2" />{{ auth.businessName || "LPG Store" }}</div>
            <div style="font-size: 0.7rem; opacity: 0.8;">{{ APP_TAGLINE }}</div>
          </div>
          <button class="btn btn-sm btn-outline-light d-lg-none" aria-label="Isara" @click="sidebarOpen = false">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>
      </div>
      <div class="px-3 py-2 border-bottom border-primary-subtle">
        <small class="opacity-75">Logged in as</small>
        <div class="fw-semibold small">{{ auth.fullName || auth.username }}</div>
        <span class="badge bg-light text-primary" style="font-size: 0.65rem;">{{ auth.role }}</span>
        <button class="btn btn-link btn-sm text-white p-0 ms-2 align-baseline" style="font-size: 0.7rem; opacity: 0.85;" @click="pwOpen = true">
          <i class="bi bi-key me-1"></i>Password
        </button>
      </div>
      <BranchSwitcher />
      <SidebarNav />
      <div class="p-3 border-top border-primary-subtle">
        <button class="btn btn-outline-light btn-sm w-100" @click="logout">
          <i class="bi bi-box-arrow-left me-2"></i>Logout
        </button>
      </div>
    </aside>

    <!-- Content -->
    <main class="flex-grow-1 min-w-0">
      <div v-if="tracking.active.value || tracking.denied.value" class="px-3 py-1 small text-center" :class="tracking.active.value ? 'bg-success-subtle text-success-emphasis' : 'bg-warning-subtle text-warning-emphasis'">
        <template v-if="tracking.active.value"><i class="bi bi-geo-alt-fill me-1"></i>Ibinabahagi ang lokasyon mo sa admin habang may delivery na naka-OUT.</template>
        <template v-else><i class="bi bi-geo-alt me-1"></i>Naka-block ang location — hindi makikita ng admin kung nasaan ka habang nagde-deliver.</template>
      </div>
      <div class="bg-white border-bottom px-4 py-2 align-items-center justify-content-between shadow-sm d-none d-lg-flex" data-app-header>
        <h6 class="mb-0 fw-bold text-primary">
          <img :src="BRAND.logo" alt="" width="22" height="22" class="app-logo me-2" />{{ auth.businessName || "LPG Management System" }}
        </h6>
        <div class="d-flex align-items-center gap-3">
          <button v-if="canInstall || manualInstall" class="btn btn-sm btn-outline-primary" @click="onInstallClick"><i class="bi bi-download me-1"></i>Install App</button>
          <OfflineStatus />
          <small class="text-muted">{{ today }}</small>
          <button class="btn btn-sm rounded-circle help-btn" :class="helpOpen ? 'btn-primary' : 'btn-outline-primary'" aria-label="Tulong" title="Tulong" @click="toggleHelp">
            <i class="bi bi-question-lg"></i>
          </button>
        </div>
      </div>
      <div class="p-3 p-lg-4">
        <div class="text-muted small mb-3 d-lg-none"><i class="bi bi-calendar me-1"></i>{{ today }}</div>
        <router-view />
      </div>
    </main>
    <ChangePasswordModal v-if="pwOpen" @close="pwOpen = false" />
    <HelpCenter />
    <InstallGuide v-if="installGuideOpen" @close="installGuideOpen = false" />

    <!-- Impersonation banner (✅ Phase 6a) -->
    <div v-if="auth.impersonating" class="imp-banner shadow">
      <i class="bi bi-eye me-1"></i>Viewing: <strong>{{ auth.impersonating.businessName }}</strong>
      bilang <strong>{{ auth.impersonating.username }}</strong> ({{ auth.impersonating.role }}) · may tatak na [SA] ang mga gagawin mo
      <button class="btn btn-sm btn-dark ms-2 py-0" @click="backToSuperAdmin"><i class="bi bi-arrow-return-left me-1"></i>Bumalik sa Super Admin</button>
    </div>
  </div>
</template>

<style scoped>
.min-w-0 { min-width: 0; }
.help-btn { width: 32px; height: 32px; padding: 0; }
.app-logo { border-radius: 5px; vertical-align: -4px; flex-shrink: 0; }
.imp-banner {
  position: fixed; bottom: 0; left: 0; right: 0; z-index: 1080;
  background: #ffc107; color: #212529; font-size: 0.8rem; text-align: center; padding: 6px 12px;
}

/* Mobile: off-canvas drawer */
.sidebar {
  position: fixed;
  top: 0;
  left: 0;
  height: 100%;
  width: 260px;
  z-index: 1050;
  transform: translateX(-100%);
  transition: transform 0.3s ease;
}
.sidebar.open { transform: translateX(0); }
.sidebar-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.4);
  z-index: 1040;
}

/* Desktop: nakapirming column */
@media (min-width: 992px) {
  .sidebar {
    position: sticky;
    width: 230px;
    height: 100vh;
    flex-shrink: 0;
    transform: none;
    transition: none;
    box-shadow: none !important;
  }
}
</style>
