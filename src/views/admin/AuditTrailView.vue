<script setup>
// ============================================================================
// Audit Trail (ADMIN) — dating "Audit" tab ng Reports, ngayon sariling page.
// Void, discount, binagong presyo, kulang ang stock, backdated at edit; huling 31 araw.
// Kada branch lang (gaya ng ibang ledger report).
// ============================================================================
import LedgerTab from "./reports/LedgerTab.vue";
import ScopeToggle from "../../components/ScopeToggle.vue";
import { useReportScope } from "../../composables/useReportScope.js";

const scope = useReportScope();
</script>

<template>
  <div class="audit-page">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
      <div>
        <h5 class="fw-bold text-primary mb-0"><i class="bi bi-shield-exclamation me-2"></i>Audit Trail</h5>
        <small class="text-muted">Mga benta na dapat bantayan: void, edit, discount, binagong presyo, kulang ang stock, backdated</small>
      </div>
      <ScopeToggle />
    </div>
    <div v-if="scope.active.value" class="alert alert-info small">
      <i class="bi bi-info-circle me-1"></i>Kada branch lang ang Audit Trail. Piliin ang isang branch sa itaas (o lumipat ng branch sa sidebar).
    </div>
    <LedgerTab v-else kind="exceptions" />
  </div>
</template>
