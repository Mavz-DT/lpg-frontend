<script setup>
// Summary card na gaya ng WRS: maliit na label sa itaas, malaking numero sa gitna
defineProps({
  label: { type: String, required: true },
  value: { type: String, required: true },
  color: { type: String, default: "text-dark" },   // hal. text-primary, text-danger
  icon: { type: String, default: "" },
  sub: { type: String, default: "" },
  change: { type: Number, default: null },          // % vs nakaraan
  invert: { type: Boolean, default: false },        // gastos: pataas = masama
});
</script>

<template>
  <div class="card border-0 shadow-sm rounded-4 text-center p-3 h-100">
    <div class="text-muted small"><i v-if="icon" :class="['bi', icon, 'me-1']"></i>{{ label }}</div>
    <div class="fw-bold fs-5 text-nowrap" :class="color">{{ value }}</div>
    <div v-if="sub || change !== null" class="small text-muted">
      <span v-if="change !== null" :class="(change >= 0) !== invert ? 'text-success' : 'text-danger'">
        <i :class="['bi', change >= 0 ? 'bi-caret-up-fill' : 'bi-caret-down-fill']"></i>{{ Math.abs(change) }}%
      </span>
      {{ sub }}
    </div>
  </div>
</template>
