<script setup>
import { ref, watch, onMounted } from "vue";
import { useRoute } from "vue-router";
import { useAuthStore } from "../../stores/auth.js";
import SidebarNav from "../../components/SidebarNav.vue";
import { formatLongDatePH } from "../../utils/phTime.js";

const route = useRoute();
const auth = useAuthStore();
const sidebarOpen = ref(false);
const today = formatLongDatePH();
const APP_TAGLINE = "LPG Retail & Distribution System";

watch(() => route.path, () => { sidebarOpen.value = false; });

async function logout() {
  await auth.logout("LOGOUT");
  window.location.href = "/login";
}

// I-refresh ang user/tenant/settings (hal. binago ng admin ang enabledMenus)
onMounted(() => { auth.refreshMe().catch(() => {}); });
</script>

<template>
  <div>
    <!-- ===================== MOBILE ===================== -->
    <div class="d-lg-none min-vh-100 bg-light">
      <nav class="navbar bg-primary px-3 py-2 sticky-top shadow-sm">
        <div class="d-flex align-items-center gap-2 min-w-0">
          <button class="btn btn-sm btn-outline-light" aria-label="Menu" @click="sidebarOpen = !sidebarOpen">
            <i :class="sidebarOpen ? 'bi bi-x-lg' : 'bi bi-list'" style="font-size: 1.2rem;"></i>
          </button>
          <div class="min-w-0">
            <div class="text-white fw-bold lh-1 small text-truncate">
              <i class="bi bi-fire me-1"></i>{{ auth.businessName || "LPG Store" }}
            </div>
            <div class="text-white lh-1" style="font-size: 0.65rem; opacity: 0.8;">{{ APP_TAGLINE }}</div>
          </div>
        </div>
        <div class="ms-auto d-flex align-items-center gap-2">
          <span class="badge bg-light text-primary" style="font-size: 0.65rem;">
            {{ auth.username }} · {{ auth.role }}
          </span>
          <button class="btn btn-sm btn-outline-light" aria-label="Logout" @click="logout">
            <i class="bi bi-box-arrow-left"></i>
          </button>
        </div>
      </nav>

      <div v-if="sidebarOpen" class="position-fixed top-0 start-0 w-100 h-100"
        style="background: rgba(0,0,0,0.4); z-index: 1040;" @click="sidebarOpen = false"></div>

      <div class="position-fixed top-0 start-0 h-100 bg-primary text-white d-flex flex-column shadow-lg"
        style="width: 260px; z-index: 1050; transition: transform 0.3s ease;"
        :style="sidebarOpen ? 'transform: translateX(0)' : 'transform: translateX(-100%)'">
        <div class="p-3 border-bottom border-primary-subtle">
          <div class="d-flex align-items-center justify-content-between mb-2">
            <div>
              <div class="fw-bold"><i class="bi bi-fire me-1"></i>{{ auth.businessName || "LPG Store" }}</div>
              <div style="font-size: 0.7rem; opacity: 0.8;">{{ APP_TAGLINE }}</div>
            </div>
            <button class="btn btn-sm btn-outline-light" aria-label="Isara" @click="sidebarOpen = false">
              <i class="bi bi-x-lg"></i>
            </button>
          </div>
          <div class="bg-white bg-opacity-10 rounded-3 px-2 py-1">
            <small class="opacity-75">Logged in as</small>
            <div class="fw-semibold small">{{ auth.fullName || auth.username }}</div>
            <span class="badge bg-light text-primary" style="font-size: 0.6rem;">{{ auth.role }}</span>
          </div>
        </div>
        <SidebarNav />
        <div class="p-3 border-top border-primary-subtle">
          <button class="btn btn-outline-light btn-sm w-100" @click="logout">
            <i class="bi bi-box-arrow-left me-2"></i>Logout
          </button>
        </div>
      </div>

      <div class="p-3">
        <div class="text-muted small mb-3"><i class="bi bi-calendar me-1"></i>{{ today }}</div>
        <router-view />
      </div>
    </div>

    <!-- ===================== DESKTOP ===================== -->
    <div class="d-none d-lg-flex min-vh-100">
      <div class="d-flex flex-column bg-primary text-white flex-shrink-0" style="width: 230px; min-height: 100vh;">
        <div class="p-3 border-bottom border-primary-subtle">
          <div class="fw-bold"><i class="bi bi-fire me-1"></i>{{ auth.businessName || "LPG Store" }}</div>
          <div style="font-size: 0.7rem; opacity: 0.8;">{{ APP_TAGLINE }}</div>
        </div>
        <div class="px-3 py-2 border-bottom border-primary-subtle">
          <small class="opacity-75">Logged in as</small>
          <div class="fw-semibold small">{{ auth.fullName || auth.username }}</div>
          <span class="badge bg-light text-primary" style="font-size: 0.65rem;">{{ auth.role }}</span>
        </div>
        <SidebarNav />
        <div class="p-3 border-top border-primary-subtle">
          <button class="btn btn-outline-light btn-sm w-100" @click="logout">
            <i class="bi bi-box-arrow-left me-2"></i>Logout
          </button>
        </div>
      </div>

      <div class="flex-grow-1 bg-light min-w-0">
        <div class="bg-white border-bottom px-4 py-2 d-flex align-items-center justify-content-between shadow-sm">
          <h6 class="mb-0 fw-bold text-primary">
            <i class="bi bi-fire me-2"></i>{{ auth.businessName || "LPG Management System" }}
          </h6>
          <small class="text-muted">{{ today }}</small>
        </div>
        <div class="p-4">
          <router-view />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.min-w-0 { min-width: 0; }
</style>
