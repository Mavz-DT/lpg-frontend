<script setup>
import { ref, onMounted, onBeforeUnmount, nextTick } from "vue";
import AppModal from "./AppModal.vue";

// Scanner ng QR / barcode.
//  - Camera: BarcodeDetector ng browser (Android Chrome: QR + barcode); kung wala (hal. iPhone) → jsQR (QR lang).
//  - Scanner gun / manual: i-type ang code sa box at Enter.
// Nag-e-emit ng "scan" sa bawat nabasa (may 2s na cooldown sa parehong code). Ang parent ang magpapasya kung isasara.
const props = defineProps({
  title: { type: String, default: "I-scan ang QR / Barcode" },
  status: { type: Object, default: null }, // { ok: boolean, text: string } — resulta ng huling scan
});
const emit = defineEmits(["scan", "close"]);

const video = ref(null);
const manual = ref("");
const manualInput = ref(null);
const camErr = ref("");
const camOn = ref(false);
let stream = null;
let timer = null;
let detector = null;
let jsQR = null;
let canvas = null;
let last = { text: "", at: 0 };

function fire(text) {
  const t = String(text || "").trim();
  if (!t) return;
  const now = Date.now();
  if (t === last.text && now - last.at < 2000) return;
  last = { text: t, at: now };
  emit("scan", t);
}

function submitManual() {
  const t = manual.value;
  manual.value = "";
  last = { text: "", at: 0 }; // sinadyang i-type/scan ulit → tanggapin
  fire(t);
}

async function startCamera() {
  camErr.value = "";
  if (!navigator.mediaDevices?.getUserMedia) {
    camErr.value = "Walang camera access sa browser na ito. Gamitin ang box sa ibaba (scanner gun o i-type).";
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
    video.value.srcObject = stream;
    await video.value.play();
    camOn.value = true;
    if ("BarcodeDetector" in window) {
      const supported = await window.BarcodeDetector.getSupportedFormats().catch(() => []);
      const want = ["qr_code", "ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39"].filter((f) => supported.includes(f));
      if (want.length) detector = new window.BarcodeDetector({ formats: want });
    }
    if (!detector) {
      jsQR = (await import("jsqr")).default;
      canvas = document.createElement("canvas");
    }
    tick();
  } catch (e) {
    camErr.value = e?.name === "NotAllowedError"
      ? "Hindi pinayagan ang camera. Payagan sa browser settings, o gamitin ang box sa ibaba."
      : "Hindi mabuksan ang camera. Gamitin ang box sa ibaba (scanner gun o i-type).";
  }
}

async function tick() {
  timer = null;
  const v = video.value;
  if (!v || !stream) return;
  try {
    if (v.readyState >= 2) {
      if (detector) {
        const codes = await detector.detect(v);
        if (codes[0]?.rawValue) fire(codes[0].rawValue);
      } else if (jsQR) {
        const w = v.videoWidth, h = v.videoHeight;
        if (w && h) {
          const scale = Math.min(1, 640 / w);
          canvas.width = Math.round(w * scale);
          canvas.height = Math.round(h * scale);
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const r = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
          if (r?.data) fire(r.data);
        }
      }
    }
  } catch { /* isang frame lang ang pumalya */ }
  if (stream) timer = setTimeout(tick, 250);
}

function stopCamera() {
  if (timer) clearTimeout(timer);
  timer = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  camOn.value = false;
}

onMounted(async () => {
  await nextTick();
  manualInput.value?.focus();
  startCamera();
});
onBeforeUnmount(stopCamera);
</script>

<template>
  <AppModal :title="title" icon="bi-qr-code-scan" @close="emit('close')">
    <div class="scan-box rounded-3 mb-2">
      <video ref="video" class="w-100 h-100" playsinline muted></video>
      <div v-if="camOn" class="scan-frame"></div>
      <div v-else-if="!camErr" class="position-absolute top-50 start-50 translate-middle text-white small">
        <span class="spinner-border spinner-border-sm me-1"></span>Binubuksan ang camera…
      </div>
    </div>
    <div v-if="camErr" class="alert alert-warning py-1 px-2 small mb-2">{{ camErr }}</div>

    <div v-if="props.status" class="alert py-1 px-2 small mb-2" :class="props.status.ok ? 'alert-success' : 'alert-danger'" role="status">
      <i :class="['bi', props.status.ok ? 'bi-check-circle-fill' : 'bi-x-circle-fill', 'me-1']"></i>{{ props.status.text }}
    </div>

    <label class="form-label small fw-semibold mb-1" for="scanManual">Scanner gun / i-type ang code</label>
    <div class="input-group input-group-sm">
      <input id="scanManual" ref="manualInput" v-model="manual" type="text" class="form-control" maxlength="300"
        placeholder="hal. ACC-0007 o barcode" autocomplete="off" @keydown.enter.prevent="submitManual" />
      <button class="btn btn-primary" type="button" :disabled="!manual.trim()" @click="submitManual">
        <i class="bi bi-search"></i>
      </button>
    </div>
    <div class="form-text">Itapat ang QR sa loob ng kahon. Tuloy-tuloy ang pag-scan hanggang isara.</div>
  </AppModal>
</template>

<style scoped>
.scan-box {
  position: relative;
  background: #111;
  aspect-ratio: 4 / 3;
  overflow: hidden;
}
.scan-box video { object-fit: cover; }
.scan-frame {
  position: absolute;
  inset: 18% 22%;
  border: 3px solid rgba(255, 255, 255, 0.85);
  border-radius: 12px;
  box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.25);
}
</style>
