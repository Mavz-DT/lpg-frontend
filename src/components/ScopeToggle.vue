<script setup>
// Pagpili: Itong branch / Lahat ng branch (Dashboard at Reports)
import { useReportScope } from "../composables/useReportScope.js";
import { useAuthStore } from "../stores/auth.js";

const auth = useAuthStore();
const { scopeAll, canScope, count } = useReportScope();
</script>

<template>
  <div v-if="canScope" class="btn-group btn-group-sm" role="group" aria-label="Saklaw ng datos">
    <button type="button" class="btn" :class="!scopeAll ? 'btn-primary' : 'btn-outline-primary'" @click="scopeAll = false">
      <i class="bi bi-shop me-1"></i>{{ auth.businessName }}
    </button>
    <button type="button" class="btn" :class="scopeAll ? 'btn-primary' : 'btn-outline-primary'" @click="scopeAll = true">
      <i class="bi bi-diagram-3 me-1"></i>Lahat ng branch ({{ count }})
    </button>
  </div>
</template>
