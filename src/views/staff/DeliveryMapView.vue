<script setup>
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { loadLeaflet, createBaseMap, colorPin, PIN_COLORS, directionsUrl, escapeHtml } from "../../utils/map.js";
import { formatPeso } from "../../composables/useMoney.js";

// ============================================================================
// Delivery Map — gaya ng online WRS: pumili ng hanggang 10 customer na may pin,
// makikita sa mapa kasama ang lokasyon mo. Dagdag sa LPG: "Open deliveries"
// para isang pindot lang ang lahat ng hindi pa naihahatid.
// ============================================================================

const MAX = 10;
const auth = useAuthStore();
const searchInput = ref("");
const selected = ref([]);
const error = ref("");
const info = ref("");
const pins = ref([]);
const mapEl = ref(null);
let L = null;
let map = null;
let userMarker = null;
const markers = new Map(); // id → marker

const canSeeDeliveries = computed(() => auth.settings.enableDelivery && (auth.isRider || auth.isAdmin || (auth.enabledMenus || []).includes("pos")));
const suggestions = computed(() => {
  const q = searchInput.value.trim().toLowerCase();
  if (q.length < 2) return [];
  return pins.value.filter((c) => c.name.toLowerCase().includes(q) && !selected.value.some((s) => s.id === c.id)).slice(0, 5);
});
const colorOf = (id) => PIN_COLORS[selected.value.findIndex((c) => c.id === id) % PIN_COLORS.length];

async function loadPins() {
  try { pins.value = (await api.get("/customers/map-pins")).data; } catch (e) { error.value = errMsg(e); }
}

function popupHtml(c, color) {
  const lines = [`<b style="color:${color}">${escapeHtml(c.name)}</b>`];
  if (c.note) lines.push(`<br><small>🚚 ${escapeHtml(c.note)}</small>`);
  if (c.address) lines.push(`<br><small>📍 ${escapeHtml(c.address)}</small>`);
  if (c.contactNumber) lines.push(`<br><small>📞 <a href="tel:${escapeHtml(c.contactNumber)}">${escapeHtml(c.contactNumber)}</a></small>`);
  if (c.balance > 0) lines.push(`<br><small style="color:#dc3545">Utang: ${escapeHtml(formatPeso(c.balance))}</small>`);
  lines.push(`<br><a href="${directionsUrl(c.latitude, c.longitude)}" target="_blank" rel="noopener">🧭 Direksyon</a>`);
  return lines.join("");
}
function addMarker(c) {
  if (!map || !L) return;
  const color = colorOf(c.id);
  const m = L.marker([c.latitude, c.longitude], { icon: colorPin(L, color, c.name) }).addTo(map).bindPopup(popupHtml(c, color));
  markers.set(c.id, m);
}
function redrawColors() {
  for (const c of selected.value) {
    const m = markers.get(c.id);
    if (m) { m.setIcon(colorPin(L, colorOf(c.id), c.name)); m.setPopupContent(popupHtml(c, colorOf(c.id))); }
  }
}
function fitBounds() {
  if (!map || !markers.size) return;
  const pts = [...markers.values()].map((m) => m.getLatLng());
  if (userMarker) pts.push(userMarker.getLatLng());
  try { map.fitBounds(pts.map((p) => [p.lat, p.lng]), { padding: [40, 40], maxZoom: 17 }); } catch { /* ok */ }
}
function select(c) {
  if (selected.value.length >= MAX) { error.value = `Maximum ${MAX} customers lang.`; return; }
  error.value = "";
  selected.value.push(c);
  searchInput.value = "";
  addMarker(c);
  fitBounds();
}
function remove(c) {
  selected.value = selected.value.filter((s) => s.id !== c.id);
  const m = markers.get(c.id);
  if (m) { m.remove(); markers.delete(c.id); }
  redrawColors();
  fitBounds();
}
function clearAll() {
  for (const m of markers.values()) m.remove();
  markers.clear();
  selected.value = [];
}

// Lahat ng hindi pa naihahatid (para sa rider: sa kanya at wala pang rider)
async function showOpenDeliveries() {
  error.value = "";
  info.value = "";
  try {
    const rows = (await api.get("/deliveries", { params: { scope: "open" } })).data;
    const byId = new Map(pins.value.map((p) => [String(p.id), p]));
    clearAll();
    const seen = new Set();
    let noPin = 0;
    for (const d of rows) {
      const k = String(d.customer || "");
      if (!k || seen.has(k)) continue;
      seen.add(k);
      const p = byId.get(k);
      if (!p) { noPin++; continue; }
      if (selected.value.length >= MAX) break;
      selected.value.push({ ...p, note: `#${d.saleNo} · ${d.delivery?.status || ""}${d.delivery?.riderName ? ` · ${d.delivery.riderName}` : ""}` });
      addMarker(selected.value.at(-1));
    }
    fitBounds();
    info.value = rows.length
      ? `${selected.value.length} sa mapa${noPin ? ` · ${noPin} customer na wala pang pin (i-pin sa Customers → Edit)` : ""}${seen.size > MAX ? ` · hanggang ${MAX} lang ang naipapakita` : ""}.`
      : "Walang open na delivery ngayon.";
  } catch (e) { error.value = errMsg(e); }
}

onMounted(async () => {
  await loadPins();
  await nextTick();
  try {
    L = await loadLeaflet();
    map = createBaseMap(L, mapEl.value);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        if (!map) return;
        const { latitude: lat, longitude: lng } = pos.coords;
        if (!markers.size) map.setView([lat, lng], 15);
        userMarker = L.circleMarker([lat, lng], { radius: 10, fillColor: "#0d6efd", color: "#fff", weight: 2, fillOpacity: 0.9 })
          .addTo(map).bindPopup("<b>📍 Your Location</b>");
        fitBounds();
      }, () => {}, { timeout: 8000 });
    }
  } catch (e) { error.value = `Hindi ma-load ang mapa: ${e.message}`; }
});
onBeforeUnmount(() => { try { map?.remove(); } catch { /* ok */ } map = null; markers.clear(); });
</script>

<template>
  <div>
    <h5 class="fw-bold text-primary mb-3"><i class="bi bi-map me-2"></i>Delivery Locations</h5>
    <div v-if="error" class="alert alert-warning py-2 small">{{ error }}</div>
    <div v-if="info" class="alert alert-info py-2 small">{{ info }}</div>

    <div class="row g-3">
      <div class="col-12 col-lg-3">
        <div class="card shadow-sm border-0 rounded-4 mb-3">
          <div class="card-header bg-primary text-white rounded-top-4 py-2 px-3 small fw-semibold">
            <i class="bi bi-search me-2"></i>Add Customers (max {{ MAX }})
          </div>
          <div class="card-body">
            <div class="position-relative">
              <input v-model="searchInput" type="text" class="form-control form-control-sm" placeholder="Type customer name..."
                :disabled="selected.length >= MAX" autocomplete="off" aria-label="Hanapin ang customer" />
              <div v-if="suggestions.length" class="position-absolute w-100 bg-white border rounded-3 shadow-sm" style="z-index: 999; top: 100%;">
                <div v-for="c in suggestions" :key="c.id" class="px-3 py-2 small" role="button" @mousedown.prevent="select(c)">
                  <i class="bi bi-geo-alt-fill me-1 text-primary"></i><span>{{ c.name }}</span>
                  <div class="text-muted" style="font-size: 0.7rem;">{{ c.address || "No address" }}</div>
                </div>
              </div>
              <div v-else-if="searchInput.length >= 2" class="position-absolute w-100 bg-white border rounded-3 shadow-sm" style="z-index: 999; top: 100%;">
                <div class="px-3 py-2 small text-muted"><i class="bi bi-info-circle me-1"></i>Walang pinned customers na nahanap.</div>
              </div>
            </div>
            <button v-if="canSeeDeliveries" class="btn btn-sm btn-outline-primary w-100 mt-2" @click="showOpenDeliveries">
              <i class="bi bi-truck-flatbed me-1"></i>Ipakita ang open deliveries
            </button>
            <div class="small text-muted mt-2">{{ pins.length }} customer na may pin. Mag-pin sa Customers → Edit → Pin Location.</div>
          </div>
        </div>

        <div v-if="selected.length" class="card shadow-sm border-0 rounded-4">
          <div class="card-header bg-white rounded-top-4 py-2 px-3 small fw-semibold text-primary d-flex justify-content-between align-items-center">
            <span><i class="bi bi-list-ul me-2"></i>Selected ({{ selected.length }}/{{ MAX }})</span>
            <button class="btn btn-link btn-sm p-0 text-danger" @click="clearAll(); info = ''">Clear</button>
          </div>
          <div class="card-body p-0">
            <div v-for="(c, i) in selected" :key="c.id" class="d-flex align-items-center gap-2 px-3 py-2 border-bottom small">
              <span class="rounded-circle flex-shrink-0" :style="{ width: '12px', height: '12px', display: 'inline-block', background: PIN_COLORS[i % PIN_COLORS.length] }"></span>
              <div class="flex-grow-1">
                <div class="fw-semibold">{{ c.name }}</div>
                <div class="text-muted" style="font-size: 0.7rem;">{{ c.note || c.address || "—" }}</div>
              </div>
              <a class="btn btn-sm btn-outline-primary py-0" style="font-size: 0.65rem;" :href="`https://www.google.com/maps/dir/?api=1&destination=${c.latitude},${c.longitude}`" target="_blank" rel="noopener" title="Direksyon"><i class="bi bi-sign-turn-right"></i></a>
              <button class="btn btn-sm btn-outline-danger py-0" style="font-size: 0.65rem;" :aria-label="`Alisin si ${c.name}`" @click="remove(c)"><i class="bi bi-x-lg"></i></button>
            </div>
          </div>
        </div>
        <div v-else class="text-center text-muted small py-4">
          <i class="bi bi-geo-alt fs-3 d-block mb-2 text-primary opacity-50"></i>
          Mag-type ng customer name para makita ang location nila sa map.
        </div>
      </div>

      <div class="col-12 col-lg-9">
        <div class="card shadow-sm border-0 rounded-4">
          <div class="card-header bg-white rounded-top-4 py-2 px-3 d-flex align-items-center justify-content-between">
            <span class="fw-semibold text-primary small"><i class="bi bi-map me-2"></i>Delivery Map</span>
            <div class="d-flex gap-3 small text-muted">
              <span><span class="rounded-circle d-inline-block me-1" style="width: 10px; height: 10px; background: #0d6efd; vertical-align: middle;"></span>Your Location</span>
              <span><i class="bi bi-geo-alt-fill me-1 text-danger"></i>Customers</span>
            </div>
          </div>
          <div ref="mapEl" style="height: 520px; border-radius: 0 0 16px 16px;"></div>
        </div>
      </div>
    </div>
  </div>
</template>
