<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "../stores/auth.js";
import { helpFor, TOUR } from "../data/helpContent.js";
import { helpOpen } from "../composables/useHelp.js";

const closeHelp = () => { helpOpen.value = false; };

// ============================================================================
// In-app guide (✅ Phase 6c): Help (?) button kada screen + guided tour sa unang login.
// Ang (?) button ay nasa header (MainLayout) para hindi matakpan ang datos sa mobile.
// Ang "tapos na ang tour" ay naka-save kada user sa device (localStorage).
// ============================================================================
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();

const help = computed(() => helpFor(route.path));
// Isara kapag lumipat ng page (lalo na sa mobile, para hindi nakaharang)
watch(() => route.path, closeHelp);
// Laging sa ilalim ng nakikitang header bumukas (iba ang taas sa mobile at desktop)
const panelTop = ref(60);
watch(helpOpen, (v) => {
  if (!v) return;
  const h = [...document.querySelectorAll("[data-app-header]")].find((el) => el.offsetParent !== null);
  panelTop.value = Math.max(8, Math.round((h ? h.getBoundingClientRect().bottom : 52) + 8));
});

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
// ADMIN: buksan ulit ang Initial Setup Wizard (para i-review o baguhin ang unang setup)
function openSetup() { helpOpen.value = false; router.push("/setup"); }

const onKey = (e) => { if (e.key === "Escape") { helpOpen.value = false; if (tourOpen.value) finishTour(); } };
onMounted(() => {
  // Huwag ipakita ang tour habang naka-impersonate (SuperAdmin) o kung tapos na
  // …o habang nasa Setup Wizard pa ang bagong account (lalabas ang tour pagkatapos)
  if (!auth.impersonating && !auth.tenant?.setupPending && !readDone()) setTimeout(() => { tourOpen.value = true; }, 600);
  window.addEventListener("keydown", onKey);
});
onUnmounted(() => window.removeEventListener("keydown", onKey));
// Pagkatapos ng Setup Wizard → saka ipakita ang tour (kung hindi pa tapos)
watch(() => auth.tenant?.setupPending, (now, was) => {
  if (was && !now && !auth.impersonating && !readDone()) setTimeout(() => { tourOpen.value = true; }, 600);
});
</script>

<template>
  <!-- Help panel para sa kasalukuyang screen (bukas mula sa (?) sa header) -->
  <div v-if="helpOpen" class="help-panel card border-0 shadow-lg" :style="{ top: `${panelTop}px`, maxHeight: `min(75vh, calc(100vh - ${panelTop + 12}px))` }" role="dialog" aria-label="Tulong">
    <div class="card-header bg-primary text-white d-flex align-items-center py-2">
      <i class="bi bi-life-preserver me-2"></i><strong class="small">{{ help?.title || "Tulong" }}</strong>
      <button type="button" class="btn-close btn-close-white ms-auto small" aria-label="Isara" @click="closeHelp"></button>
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
      <button v-if="auth.isAdmin && !auth.billingLocked" class="btn btn-sm btn-outline-secondary ms-2" @click="openSetup"><i class="bi bi-magic me-1"></i>Setup Wizard</button>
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
/* Bumubukas sa ilalim ng header, kanan (katapat ng (?) button) */
.help-panel { position: fixed; right: 12px; width: min(360px, calc(100vw - 24px)); z-index: 1076; display: flex; flex-direction: column; }
.tour-icon { width: 56px; height: 56px; border-radius: 50%; background: #e7f1ff; color: #0d6efd; display: flex; align-items: center; justify-content: center; font-size: 1.6rem; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #dee2e6; }
.dot.on { background: #0d6efd; }
</style>
