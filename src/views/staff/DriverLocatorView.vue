<script setup>
import { ref, onMounted, onBeforeUnmount } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { loadLeaflet, createBaseMap, colorPin, PIN_COLORS, escapeHtml } from "../../utils/map.js";
import { saleNoLabel } from "../../utils/receipt.js";

// ============================================================================
// Driver Locator — gaya ng online WRS: Store Location + listahan ng riders (kaliwa),
// Live Driver Map (kanan). Nagre-refresh kada 15s habang bukas ang page.
// ============================================================================

const auth = useAuthStore();
const mapEl = ref(null);
const riders = ref([]);
const store = ref(null);
const settingStore = ref(false);
const error = ref("");
const lastRefresh = ref(null);
let L = null, map = null, storeMarker = null, pollTimer = null, firstFit = true;
const markers = new Map(); // userId → marker

const colorOf = (name) => {
  let h = 0;
  for (const ch of name || "") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PIN_COLORS[h % PIN_COLORS.length];
};
function timeAgo(at) {
  if (!at) return "—";
  const m = Math.floor((Date.now() - new Date(at).getTime()) / 60000);
  if (m < 1) return "ngayon lang";
  if (m < 60) return `${m} min ang nakalipas`;
  return `${Math.floor(m / 60)} oras ang nakalipas`;
}
const popup = (r) => `<strong>${escapeHtml(r.fullName || r.username)}</strong><br><small>${r.online ? "🟢 Online" : "⚪ Offline"} · ${escapeHtml(timeAgo(r.location.at))}${r.location.accuracy ? ` · ±${r.location.accuracy}m` : ""}</small>`
  + (r.deliveries.length ? `<hr class="my-1"><small>${r.deliveries.map((d) => `${escapeHtml(saleNoLabel(d.saleNo))} · ${escapeHtml(d.customerName)}<br><span class="text-muted">${escapeHtml(d.address)}</span>`).join("<br>")}</small>` : "");

function render() {
  if (!map) return;
  const seen = new Set();
  for (const r of riders.value) {
    if (!r.location) continue;
    const id = String(r.userId);
    seen.add(id);
    const color = r.online ? colorOf(r.username) : "#9e9e9e";
    const pos = [r.location.lat, r.location.lng];
    let m = markers.get(id);
    if (!m) { m = L.marker(pos, { icon: colorPin(L, color, r.username) }).addTo(map).bindPopup(popup(r)); markers.set(id, m); }
    else { m.setLatLng(pos); m.setIcon(colorPin(L, color, r.username)); m.setPopupContent(popup(r)); }
  }
  for (const [id, m] of markers) if (!seen.has(id)) { m.remove(); markers.delete(id); }
  if (store.value) {
    const pos = [store.value.lat, store.value.lng];
    if (!storeMarker) storeMarker = L.marker(pos, { icon: colorPin(L, "#0d6efd", "Store") }).addTo(map).bindPopup("<strong>Tindahan</strong>");
    else storeMarker.setLatLng(pos);
  } else if (storeMarker) { storeMarker.remove(); storeMarker = null; }
  if (firstFit) {
    const pts = [...riders.value.filter((r) => r.location).map((r) => [r.location.lat, r.location.lng]), ...(store.value ? [[store.value.lat, store.value.lng]] : [])];
    if (pts.length) { firstFit = false; try { map.fitBounds(pts, { padding: [40, 40], maxZoom: 16 }); } catch { /* ok */ } }
  }
}

async function load() {
  try {
    const d = (await api.get("/rider-location")).data;
    riders.value = d.riders;
    store.value = d.store;
    lastRefresh.value = new Date();
    error.value = "";
    render();
  } catch (e) { error.value = errMsg(e, "Hindi ma-load ang lokasyon ng riders."); }
}
function focus(r) {
  if (!r.location || !map) return;
  map.setView([r.location.lat, r.location.lng], 16);
  markers.get(String(r.userId))?.openPopup();
}
async function saveStore(lat, lng) {
  try {
    store.value = (await api.put("/rider-location/store", { lat, lng })).data.store;
    settingStore.value = false;
    render();
  } catch (e) { error.value = errMsg(e); }
}
async function clearStore() {
  if (!confirm("Alisin ang pin ng tindahan?")) return;
  try { await api.put("/rider-location/store", { clear: true }); store.value = null; render(); } catch (e) { error.value = errMsg(e); }
}

onMounted(async () => {
  try {
    L = await loadLeaflet();
    map = createBaseMap(L, mapEl.value);
    map.on("click", (e) => { if (settingStore.value) saveStore(e.latlng.lat, e.latlng.lng); });
  } catch { error.value = "Hindi ma-load ang mapa (offline?)."; }
  await load();
  pollTimer = setInterval(load, 15000);
});
onBeforeUnmount(() => {
  if (pollTimer) clearInterval(pollTimer);
  try { map?.remove(); } catch { /* ok */ }
  map = null; markers.clear(); storeMarker = null;
});
</script>

<template>
  <div>
    <h5 class="fw-bold text-primary mb-4"><i class="bi bi-geo-alt me-2"></i>Driver Locator</h5>
    <div v-if="error" class="alert alert-warning py-2 small">{{ error }}</div>

    <div class="row g-3">
      <div class="col-12 col-lg-3">
        <div v-if="auth.isAdmin" class="card shadow-sm border-0 rounded-4 mb-3">
          <div class="card-header bg-primary text-white rounded-top-4 py-2 px-3 small fw-semibold"><i class="bi bi-shop me-2"></i>Store Location</div>
          <div class="card-body">
            <div class="small text-muted mb-2">
              <template v-if="store"><i class="bi bi-geo-alt-fill text-primary me-1"></i>Naka-pin na ang store. <button class="btn btn-link btn-sm p-0 text-danger" @click="clearStore">Alisin</button></template>
              <template v-else>Wala pang store pin.</template>
            </div>
            <button class="btn btn-sm w-100" :class="settingStore ? 'btn-warning' : 'btn-outline-primary'" @click="settingStore = !settingStore">
              <i class="bi bi-geo me-1"></i>{{ settingStore ? "I-click ang map para i-pin..." : "Set Store Location" }}
            </button>
          </div>
        </div>

        <div class="card shadow-sm border-0 rounded-4">
          <div class="card-header bg-white rounded-top-4 py-2 px-3 small fw-semibold text-primary d-flex align-items-center justify-content-between">
            <span><i class="bi bi-people me-2"></i>Riders ({{ riders.length }})</span>
            <span v-if="lastRefresh" class="text-muted" style="font-size: 0.65rem;">{{ lastRefresh.toLocaleTimeString("en-PH", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Asia/Manila" }) }}</span>
          </div>
          <div class="card-body p-0">
            <div v-if="!riders.length" class="text-center text-muted small py-4">Walang rider. Gumawa ng RIDER account sa Manage Users.</div>
            <div v-for="r in riders" :key="r.userId" class="d-flex align-items-start gap-2 px-3 py-2 border-bottom small" :role="r.location ? 'button' : undefined" @click="focus(r)">
              <span class="rounded-circle flex-shrink-0 mt-1" :style="{ width: '12px', height: '12px', display: 'inline-block', background: r.online ? colorOf(r.username) : '#9e9e9e' }"></span>
              <div class="flex-grow-1 min-w-0">
                <div class="fw-semibold">{{ r.fullName || r.username }}</div>
                <div class="text-muted" style="font-size: 0.7rem;">
                  <template v-if="r.location"><span :class="r.online ? 'text-success' : ''">{{ r.online ? "🟢 Online" : "⚪ Offline" }}</span> · {{ timeAgo(r.location.at) }}</template>
                  <template v-else-if="r.deliveries.length">⏳ Hinihintay ang lokasyon…</template>
                  <template v-else>Walang delivery na naka-OUT</template>
                </div>
                <div v-for="d in r.deliveries" :key="d.saleNo" class="text-truncate" style="font-size: 0.7rem;"><i class="bi bi-truck me-1"></i>{{ saleNoLabel(d.saleNo) }} · {{ d.customerName }}</div>
              </div>
            </div>
          </div>
        </div>
        <p class="small text-muted mt-2 mb-0"><i class="bi bi-shield-lock me-1"></i>Nagbabahagi lang ng lokasyon ang rider habang may delivery na naka-OUT.</p>
      </div>

      <div class="col-12 col-lg-9">
        <div class="card shadow-sm border-0 rounded-4">
          <div class="card-header bg-white rounded-top-4 py-2 px-3 d-flex align-items-center justify-content-between">
            <span class="fw-semibold text-primary small"><i class="bi bi-map me-2"></i>Live Driver Map</span>
            <div class="d-flex gap-3 small text-muted"><span><i class="bi bi-shop me-1 text-primary"></i>Store</span><span><i class="bi bi-geo-alt-fill me-1 text-success"></i>Riders</span></div>
          </div>
          <div ref="mapEl" :style="{ height: '520px', borderRadius: '0 0 16px 16px', cursor: settingStore ? 'crosshair' : '' }"></div>
        </div>
      </div>
    </div>
  </div>
</template>
