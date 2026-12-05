<script setup>
import { ref, onMounted, onBeforeUnmount, watch } from "vue";
import { loadLeaflet, createBaseMap, currentPosition, DEFAULT_CENTER } from "../utils/map.js";

// Pin Location ng customer (gaya ng WRS): click sa mapa o i-drag ang pin; "Use My Location"; "Remove Pin".
// v-model:latitude at v-model:longitude (null = walang pin)
const props = defineProps({ latitude: { type: Number, default: null }, longitude: { type: Number, default: null } });
const emit = defineEmits(["update:latitude", "update:longitude"]);

const el = ref(null);
const locating = ref(false);
const err = ref("");
let L = null;
let map = null;
let marker = null;

const setPin = (lat, lng) => {
  emit("update:latitude", Math.round(lat * 1e6) / 1e6);
  emit("update:longitude", Math.round(lng * 1e6) / 1e6);
};
function placeMarker(lat, lng) {
  if (!map) return;
  if (marker) { marker.setLatLng([lat, lng]); return; }
  marker = L.marker([lat, lng], { draggable: true }).addTo(map);
  marker.on("dragend", (e) => { const p = e.target.getLatLng(); setPin(p.lat, p.lng); });
}

onMounted(async () => {
  L = await loadLeaflet();
  const has = props.latitude !== null && props.longitude !== null;
  map = createBaseMap(L, el.value, { center: has ? [props.latitude, props.longitude] : DEFAULT_CENTER, zoom: has ? 17 : 13 });
  if (has) placeMarker(props.latitude, props.longitude);
  map.on("click", (e) => { placeMarker(e.latlng.lat, e.latlng.lng); setPin(e.latlng.lat, e.latlng.lng); });
  // Nasa loob ng modal: ayusin ang laki pagkatapos lumabas
  setTimeout(() => map && map.invalidateSize(), 250);
});
onBeforeUnmount(() => { try { map?.remove(); } catch { /* ok */ } map = null; marker = null; });

watch(() => [props.latitude, props.longitude], ([lat, lng]) => {
  if (lat === null || lng === null) { if (marker) { marker.remove(); marker = null; } }
});

async function useMyLocation() {
  err.value = "";
  locating.value = true;
  try {
    const p = await currentPosition();
    placeMarker(p.lat, p.lng);
    setPin(p.lat, p.lng);
    map?.setView([p.lat, p.lng], 18);
  } catch (e) { err.value = e.message; } finally { locating.value = false; }
}
function removePin() {
  emit("update:latitude", null);
  emit("update:longitude", null);
}
</script>

<template>
  <div>
    <label class="form-label small fw-semibold mb-1">
      <i class="bi bi-pin-map me-1"></i>Pin Location
      <span class="text-muted fw-normal">(click sa mapa para mag-set ng pin, pwedeng i-drag)</span>
    </label>
    <div class="d-flex gap-2 mb-2 flex-wrap align-items-center">
      <button type="button" class="btn btn-sm btn-outline-primary" :disabled="locating" @click="useMyLocation">
        <span v-if="locating"><span class="spinner-border spinner-border-sm me-1"></span>Getting location...</span>
        <span v-else><i class="bi bi-crosshair me-1"></i>Use My Location</span>
      </button>
      <button v-if="latitude !== null" type="button" class="btn btn-sm btn-outline-danger" @click="removePin"><i class="bi bi-pin me-1"></i>Remove Pin</button>
      <span v-if="latitude !== null" class="small text-muted">{{ latitude.toFixed(6) }}, {{ longitude.toFixed(6) }}</span>
    </div>
    <div v-if="err" class="small text-danger mb-1">{{ err }}</div>
    <div ref="el" style="height: 280px; border-radius: 12px; overflow: hidden; border: 1px solid #dee2e6;"></div>
  </div>
</template>
