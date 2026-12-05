<script setup>
import { computed } from "vue";
import AppModal from "./AppModal.vue";
import { manualInstall, iosBrowser } from "../pwa.js";

// Gabay sa pag-install kapag walang native na Install prompt: iPhone/iPad at Safari sa Mac
const emit = defineEmits(["close"]);
const browser = iosBrowser();
const notSafari = computed(() => manualInstall.value === "ios" && browser !== "Safari");
</script>

<template>
  <AppModal title="I-install ang app" icon="bi-download" @close="emit('close')">
    <!-- ===== iPhone / iPad ===== -->
    <template v-if="manualInstall === 'ios'">
      <div v-if="notSafari" class="alert alert-warning py-2 small mb-3">
        <i class="bi bi-exclamation-triangle me-1"></i>Naka-{{ browser }} ka. Pinaka-maaasahan ang <strong>Safari</strong>:
        kopyahin ang link at buksan ito sa Safari, saka sundin ang mga hakbang sa ibaba.
      </div>
      <p class="small text-muted mb-3">Sa iPhone at iPad, mano-mano ang pag-install. Tatlong hakbang lang:</p>
      <ol class="steps list-unstyled mb-3">
        <li>
          <span class="n">1</span>
          <div>Pindutin ang <strong>Share</strong> button
            <span class="key"><i class="bi bi-box-arrow-up"></i></span>
            <div class="small text-muted">Nasa ibaba ng screen sa iPhone, nasa itaas sa iPad. Kung hindi makita, i-scroll pataas nang kaunti.</div>
          </div>
        </li>
        <li>
          <span class="n">2</span>
          <div>Mag-scroll pababa at piliin ang <strong>Add to Home Screen</strong>
            <span class="key"><i class="bi bi-plus-square"></i></span>
          </div>
        </li>
        <li>
          <span class="n">3</span>
          <div>Pindutin ang <strong>Add</strong> sa kanang itaas.</div>
        </li>
      </ol>
      <div class="alert alert-info py-2 small mb-0">
        <i class="bi bi-bell me-1"></i><strong>Para sa notifications (rider):</strong> buksan ang app mula sa <strong>icon sa Home Screen</strong>,
        hindi sa Safari, saka i-on ang notifications sa Delivery Details. Kailangan ng iOS 16.4 o mas bago.
      </div>
    </template>

    <!-- ===== Safari sa Mac ===== -->
    <template v-else-if="manualInstall === 'mac-safari'">
      <p class="small text-muted mb-3">Sa Safari sa Mac, idinadagdag ang app sa Dock:</p>
      <ol class="steps list-unstyled mb-3">
        <li>
          <span class="n">1</span>
          <div>Sa menu bar sa itaas, i-click ang <strong>File</strong>
            <div class="small text-muted">O ang Share button <span class="key"><i class="bi bi-box-arrow-up"></i></span> sa toolbar.</div>
          </div>
        </li>
        <li>
          <span class="n">2</span>
          <div>Piliin ang <strong>Add to Dock…</strong>
            <span class="key"><i class="bi bi-window-dock"></i></span>
          </div>
        </li>
        <li>
          <span class="n">3</span>
          <div>I-click ang <strong>Add</strong>. Bubukas na ito na parang hiwalay na app mula sa Dock.</div>
        </li>
      </ol>
      <div class="alert alert-secondary py-2 small mb-0">
        <i class="bi bi-info-circle me-1"></i>Kailangan ng macOS Sonoma (Safari 17) o mas bago. Kung wala ang "Add to Dock",
        buksan ang app sa <strong>Chrome</strong> o <strong>Edge</strong> at gamitin ang Install App button doon.
      </div>
    </template>

    <template #footer>
      <button class="btn btn-primary btn-sm" @click="emit('close')">Sige</button>
    </template>
  </AppModal>
</template>

<style scoped>
.steps { display: grid; gap: 0.85rem; }
.steps li { display: flex; gap: 0.75rem; align-items: flex-start; font-size: 0.9rem; }
.n { flex: 0 0 26px; height: 26px; border-radius: 50%; background: #e7f1ff; color: #0d6efd; font-weight: 700; font-size: 0.8rem; display: flex; align-items: center; justify-content: center; }
.key { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; border: 1px solid #ced4da; border-radius: 6px; margin-left: 4px; color: #0d6efd; vertical-align: middle; }
</style>
