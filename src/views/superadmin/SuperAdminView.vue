<script setup>
import { useAuthStore } from "../../stores/auth.js";
import { formatLongDatePH } from "../../utils/phTime.js";

// Phase 0: placeholder. Tenants list, impersonation, announcements → Phase 6.
const auth = useAuthStore();

async function logout() {
  await auth.logout("LOGOUT");
  window.location.href = "/login";
}
</script>

<template>
  <div class="min-vh-100 bg-light">
    <nav class="navbar bg-dark px-3 py-2 shadow-sm">
      <span class="text-white fw-bold"><i class="bi bi-shield-lock me-2"></i>Super Admin · LPG</span>
      <div class="ms-auto d-flex align-items-center gap-2">
        <span class="badge bg-light text-dark">{{ auth.username }}</span>
        <button class="btn btn-sm btn-outline-light" @click="logout">
          <i class="bi bi-box-arrow-left me-1"></i>Logout
        </button>
      </div>
    </nav>
    <div class="container py-4">
      <div class="text-muted small mb-3"><i class="bi bi-calendar me-1"></i>{{ formatLongDatePH() }}</div>
      <div class="card border-0 shadow-sm">
        <div class="card-body text-center text-muted py-5">
          <i class="bi bi-buildings fs-1 d-block mb-2"></i>
          <div class="fw-semibold">Super Admin Console</div>
          <small>Tenants, impersonation, announcements, at monitoring — idadagdag sa Phase 6.</small>
        </div>
      </div>
    </div>
  </div>
</template>
