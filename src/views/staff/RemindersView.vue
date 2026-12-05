<script setup>
import { ref, computed, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";

// ============================================================================
// Admin Reminders — gaya ng online WRS: mga paalala mula sa admin para sa staff at rider.
// Nauuna ang URGENT (pula, buong lapad); ang iba ay naka-grid.
// ============================================================================

const rows = ref([]);
const loading = ref(true);
const error = ref("");
const TYPES = {
  INFO: { label: "Info", icon: "bi-info-circle-fill", cls: "primary" },
  WARNING: { label: "Warning", icon: "bi-exclamation-triangle-fill", cls: "warning" },
  URGENT: { label: "Urgent", icon: "bi-exclamation-octagon-fill", cls: "danger" },
  REMINDER: { label: "Reminder", icon: "bi-bell-fill", cls: "success" },
};
const cfg = (t) => TYPES[t] || TYPES.INFO;
const urgent = computed(() => rows.value.filter((r) => r.type === "URGENT"));
const others = computed(() => rows.value.filter((r) => r.type !== "URGENT"));

function timeAgo(d) {
  const s = Math.max(0, Math.floor((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 60) return "ngayon lang";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hr ago`;
  const days = Math.floor(h / 24);
  return days === 1 ? "kahapon" : `${days} days ago`;
}

async function load() {
  loading.value = true;
  error.value = "";
  try { rows.value = (await api.get("/reminders/active")).data; } catch (e) { error.value = errMsg(e, "Hindi ma-load ang reminders."); } finally { loading.value = false; }
}
onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex align-items-center justify-content-between mb-4">
      <h5 class="fw-bold text-primary mb-0"><i class="bi bi-megaphone me-2"></i>Admin Reminders</h5>
      <button class="btn btn-sm btn-outline-primary" :disabled="loading" @click="load"><i class="bi bi-arrow-clockwise me-1"></i>Refresh</button>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="loading" class="text-center py-5"><span class="spinner-border text-primary"></span></div>
    <div v-else-if="!rows.length" class="text-center text-muted py-5">
      <i class="bi bi-check2-circle fs-1 d-block mb-2 text-success"></i>
      Walang active reminders mula sa admin.
    </div>
    <template v-else>
      <div v-for="r in urgent" :key="r._id" class="card border-0 shadow-sm rounded-4 mb-3 bg-danger text-white">
        <div class="card-body d-flex gap-3">
          <i class="bi bi-exclamation-octagon-fill fs-3"></i>
          <div class="flex-grow-1">
            <div class="d-flex justify-content-between flex-wrap gap-2 mb-1">
              <span class="badge bg-white text-danger">URGENT</span>
              <small class="opacity-75">{{ timeAgo(r.createdAt) }}</small>
            </div>
            <div class="fw-semibold" style="white-space: pre-wrap;">{{ r.message }}</div>
          </div>
        </div>
      </div>
      <div class="row g-3">
        <div v-for="r in others" :key="r._id" class="col-md-6">
          <div class="card h-100 shadow-sm rounded-4 border-0 border-start border-4" :class="`border-${cfg(r.type).cls}`">
            <div class="card-body">
              <div class="d-flex justify-content-between mb-2">
                <span class="badge" :class="`text-bg-${cfg(r.type).cls}`"><i :class="['bi', cfg(r.type).icon, 'me-1']"></i>{{ cfg(r.type).label }}</span>
                <small class="text-muted">{{ timeAgo(r.createdAt) }}</small>
              </div>
              <div style="white-space: pre-wrap;">{{ r.message }}</div>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
