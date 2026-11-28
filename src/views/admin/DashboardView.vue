<script setup>
import { useAuthStore } from "../../stores/auth.js";
import { businessDay } from "../../utils/phTime.js";

// Phase 0: empty shell. Ang KPIs, cylinder meter, at graphs ay sa Phase 4.
const auth = useAuthStore();
const day = businessDay();

const placeholders = [
  { label: "Benta Ngayong Araw", icon: "bi-cash-coin", color: "primary" },
  { label: "Refill / Swap / New Set", icon: "bi-arrow-left-right", color: "success" },
  { label: "Outstanding na Utang", icon: "bi-journal-text", color: "danger" },
  { label: "Deposit Liability", icon: "bi-safe", color: "warning" },
];
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0">Dashboard</h5>
        <small class="text-muted">Business day: {{ day }} · Mabuhay, {{ auth.fullName || auth.username }}!</small>
      </div>
    </div>

    <div class="row g-3 mb-3">
      <div v-for="p in placeholders" :key="p.label" class="col-6 col-xl-3">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body">
            <div class="d-flex align-items-center gap-2 mb-2">
              <span :class="`badge bg-${p.color}-subtle text-${p.color}-emphasis p-2`">
                <i :class="['bi', p.icon]"></i>
              </span>
              <small class="text-muted fw-semibold">{{ p.label }}</small>
            </div>
            <div class="fs-4 fw-bold text-body-tertiary">—</div>
          </div>
        </div>
      </div>
    </div>

    <div class="card border-0 shadow-sm">
      <div class="card-body text-center text-muted py-5">
        <i class="bi bi-cone-striped fs-1 d-block mb-2"></i>
        <div class="fw-semibold">Ginagawa pa ang dashboard</div>
        <small>Lalabas dito ang benta, cylinder inventory (Full / Empty / Customer-held), at monthly graphs.</small>
      </div>
    </div>
  </div>
</template>
