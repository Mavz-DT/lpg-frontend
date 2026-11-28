<script setup>
import { ref, computed, onMounted, onUnmounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "../stores/auth.js";
import { helpFor, TOUR } from "../data/helpContent.js";

// ============================================================================
// In-app guide (✅ Phase 6c): Help (?) button kada screen + guided tour sa unang login.
// Ang "tapos na ang tour" ay naka-save kada user sa device (localStorage).
// ============================================================================
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const helpOpen = ref(false);
const help = computed(() => helpFor(route.path));

const tourKey = computed(() => `lpgTourDone:${auth.user?.id || "x"}`);
const steps = computed(() => TOUR[auth.role] || TOUR.STAFF);
const tourOpen = ref(false);
const step = ref(0);
const cur = computed(() => steps.value[step.value]);

const readDone = () => { try { return localStorage.getItem(tourKey.value) === "1"; } catch { return true; } };
function finishTour() {
  tourOpen.value = false;
  try { localStorage.setItem(tourKey.value, "1"); } catch { /* ok */ }
}
function startTour() { helpOpen.value = false; step.value = 0; tourOpen.value = true; }
function go(to) { finishTour(); router.push(to); }

const onKey = (e) => { if (e.key === "Escape") { helpOpen.value = false; if (tourOpen.value) finishTour(); } };
onMounted(() => {
  // Huwag ipakita ang tour habang naka-impersonate (SuperAdmin) o kung tapos na
  if (!auth.impersonating && !readDone()) setTimeout(() => { tourOpen.value = true; }, 600);
  window.addEventListener("keydown", onKey);
});
onUnmounted(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <!-- Floating Help button -->
  <button class="help-fab btn btn-primary rounded-circle shadow" :class="{ raised: auth.impersonating }"
    aria-label="Tulong" title="Tulong" @click="helpOpen = !helpOpen">
    <i class="bi bi-question-lg"></i>
  </button>

  <!-- Help panel para sa kasalukuyang screen -->
  <div v-if="helpOpen" class="help-panel card border-0 shadow-lg" :class="{ raised: auth.impersonating }" role="dialog" aria-label="Tulong">
    <div class="card-header bg-primary text-white d-flex align-items-center py-2">
      <i class="bi bi-life-preserver me-2"></i><strong class="small">{{ help?.title || "Tulong" }}</strong>
      <button type="button" class="btn-close btn-close-white ms-auto small" aria-label="Isara" @click="helpOpen = false"></button>
    </div>
    <div class="card-body small overflow-auto">
      <template v-if="help">
        <div v-for="s in help.sections" :key="s.h" class="mb-2">
          <div class="fw-semibold mb-1">{{ s.h }}</div>
          <ul class="ps-3 mb-0"><li v-for="(it, i) in s.items" :key="i" class="mb-1">{{ it }}</li></ul>
        </div>
      </template>
      <p v-else class="text-muted mb-0">Walang gabay para sa screen na ito.</p>
    </div>
    <div class="card-footer bg-white d-flex">
      <button class="btn btn-sm btn-outline-primary" @click="startTour"><i class="bi bi-signpost-split me-1"></i>Ulitin ang tour</button>
    </div>
  </div>

  <!-- Guided tour -->
  <div v-if="tourOpen && cur" class="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
    style="background: rgba(0,0,0,0.55); z-index: 1095;" role="dialog" aria-modal="true" :aria-label="cur.title">
    <div class="card border-0 shadow-lg rounded-4" style="max-width: 420px; width: 100%;">
      <div class="card-body p-4 text-center">
        <div class="tour-icon mx-auto mb-3"><i :class="['bi', cur.icon]"></i></div>
        <h6 class="fw-bold">{{ cur.title }}</h6>
        <p class="small text-muted mb-3">{{ cur.text }}</p>
        <div class="d-flex justify-content-center gap-1 mb-3" aria-hidden="true">
          <span v-for="(s, i) in steps" :key="i" class="dot" :class="{ on: i === step }"></span>
        </div>
        <div class="d-flex gap-2 justify-content-between">
          <button class="btn btn-sm btn-link text-muted" @click="finishTour">Laktawan</button>
          <div class="d-flex gap-2">
            <button v-if="step > 0" class="btn btn-sm btn-outline-secondary" @click="step--">Bumalik</button>
            <button v-if="cur.to" class="btn btn-sm btn-outline-primary" @click="go(cur.to)">Pumunta</button>
            <button v-if="step < steps.length - 1" class="btn btn-sm btn-primary" @click="step++">Susunod</button>
            <button v-else class="btn btn-sm btn-primary" @click="finishTour">Tapos na</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.help-fab { position: fixed; right: 16px; bottom: 16px; width: 44px; height: 44px; z-index: 1075; padding: 0; }
.help-fab.raised { bottom: 56px; }
.help-panel { position: fixed; right: 16px; bottom: 70px; width: min(360px, calc(100vw - 32px)); max-height: min(70vh, 520px); z-index: 1076; display: flex; flex-direction: column; }
.help-panel.raised { bottom: 110px; }
.tour-icon { width: 56px; height: 56px; border-radius: 50%; background: #e7f1ff; color: #0d6efd; display: flex; align-items: center; justify-content: center; font-size: 1.6rem; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #dee2e6; }
.dot.on { background: #0d6efd; }
</style>
