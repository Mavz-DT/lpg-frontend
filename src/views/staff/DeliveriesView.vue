<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { currentPosition } from "../../utils/map.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import { formatPeso } from "../../composables/useMoney.js";
import { LINE_LABEL, saleNoLabel } from "../../utils/receipt.js";
import { getPushStatus, enablePush, disablePush, sendTestPush, isIos, isStandalone } from "../../services/push.js";

// ============================================================================
// Mga Delivery — iisang screen para sa STAFF/ADMIN (board + assign) at sa RIDER
// (sariling delivery + "Kunin" ang wala pang rider). Nagre-refresh kada 30s.
// ============================================================================
const auth = useAuthStore();
const isRider = computed(() => auth.isRider);
const scope = ref("open");
const rows = ref([]);
const riders = ref([]);
const loading = ref(true);
const error = ref("");
const flash = ref("");
let timer = null;

const STATUS = {
  PENDING: { label: "Naghihintay", cls: "text-bg-secondary" },
  OUT: { label: "Paalis / nasa daan", cls: "text-bg-primary" },
  DELIVERED: { label: "Na-deliver", cls: "text-bg-success" },
  FAILED: { label: "Hindi natuloy", cls: "text-bg-danger" },
  CANCELLED: { label: "Kanselado", cls: "text-bg-dark" },
};
const fmt = (d) => (d ? new Date(d).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" }) : "");
const notify = (m) => { flash.value = m; setTimeout(() => { if (flash.value === m) flash.value = ""; }, 4000); };
const mapUrl = (a) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;
const itemsText = (s) => s.lines.map((l) => `${l.qty}× ${LINE_LABEL[l.lineType]} ${l.brand} ${l.size}`).join(", ");
const mine = (s) => String(s.delivery.rider || "") === String(auth.user?.id || "");

const mineRows = computed(() => rows.value.filter((s) => mine(s)));
const unassigned = computed(() => rows.value.filter((s) => !s.delivery.rider));

async function load(silent = false) {
  if (!silent) loading.value = true;
  try {
    rows.value = (await api.get("/deliveries", { params: { scope: scope.value } })).data;
    if (!isRider.value) riders.value = (await api.get("/deliveries/riders")).data;
    error.value = "";
  } catch (e) {
    if (!silent) error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
const setScope = (s) => { scope.value = s; load(); };

async function run(fn, okMsg) {
  error.value = "";
  try {
    await fn();
    if (okMsg) notify(okMsg);
    window.dispatchEvent(new Event("lpg:deliveries-changed"));
    await load(true);
  } catch (e) {
    error.value = errMsg(e);
    await load(true);
  }
}
const assign = (s, riderId) => run(() => api.post(`/deliveries/${s._id}/assign`, { riderId: riderId || null }), "Na-update ang rider.");
const claim = (s) => run(() => api.post(`/deliveries/${s._id}/claim`), `Sa iyo na ang ${saleNoLabel(s.saleNo)}.`);
const out = (s) => run(() => api.post(`/deliveries/${s._id}/out`), "Paalis na.");
// Nasa bahay na ng customer → i-pin ang lokasyon (para sa Delivery Map sa susunod)
const pinning = ref(null);
async function pinHere(s) {
  if (!s.customer) return;
  if (!confirm(`I-pin ang kasalukuyang lokasyon mo bilang lokasyon ni ${s.customerName}?`)) return;
  pinning.value = s._id;
  try {
    const p = await currentPosition();
    await api.put(`/customers/${s.customer}/location`, { latitude: p.lat, longitude: p.lng });
    flash.value = `Na-pin ang lokasyon ni ${s.customerName}${p.accuracy ? ` (±${Math.round(p.accuracy)} m)` : ""}.`;
  } catch (e) { error.value = e.response ? errMsg(e) : e.message; } finally { pinning.value = null; }
}

// Na-deliver
const doneFor = ref(null);
const done = reactive({ collected: "", method: "CASH", refNo: "" });
const doneErr = ref("");
function openDone(s) {
  doneFor.value = s;
  Object.assign(done, { collected: s.codDue || "", method: "CASH", refNo: "" });
  doneErr.value = "";
}
const shortBy = computed(() => (doneFor.value?.codDue ? Math.max(0, Math.round((doneFor.value.codDue - Number(done.collected || 0)) * 100) / 100) : 0));
async function submitDone() {
  doneErr.value = "";
  try {
    await api.post(`/deliveries/${doneFor.value._id}/delivered`, { collected: Number(done.collected || 0), method: done.method, refNo: done.refNo });
    notify(`Na-deliver ang ${saleNoLabel(doneFor.value.saleNo)}.`);
    doneFor.value = null;
    window.dispatchEvent(new Event("lpg:deliveries-changed"));
    await load(true);
  } catch (e) { doneErr.value = errMsg(e); }
}

// Hindi natuloy
const failFor = ref(null);
const failReason = ref("");
const failErr = ref("");
async function submitFail() {
  failErr.value = "";
  try {
    await api.post(`/deliveries/${failFor.value._id}/failed`, { reason: failReason.value });
    notify(`Kinansela ang ${saleNoLabel(failFor.value.saleNo)}; naibalik ang stock.`);
    failFor.value = null;
    await load(true);
  } catch (e) { failErr.value = errMsg(e); }
}

// ===== Notifications para sa rider (✅ Phase 6b) =====
const pushStatus = ref("");
const pushBusy = ref(false);
const pushMsg = ref("");
const iosNeedsInstall = isIos() && !isStandalone();
async function refreshPush() { pushStatus.value = await getPushStatus(); }
async function turnOnPush() {
  pushBusy.value = true; pushMsg.value = "";
  try { pushStatus.value = await enablePush(); pushMsg.value = "Naka-on na ang notifications."; }
  catch (e) { pushMsg.value = e.message; await refreshPush(); }
  finally { pushBusy.value = false; }
}
async function turnOffPush() { pushStatus.value = await disablePush(); pushMsg.value = "Naka-off ang notifications sa device na ito."; }
async function testPush() {
  try { const r = await sendTestPush(); pushMsg.value = r.sent ? "Naipadala ang test — tingnan ang notification." : "Walang device na naka-subscribe."; }
  catch (e) { pushMsg.value = errMsg(e); }
}

onMounted(() => {
  if (auth.isRider) refreshPush();
  load();
  timer = setInterval(() => { if (document.visibilityState === "visible") load(true); }, 30000);
});
onUnmounted(() => clearInterval(timer));
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-truck-flatbed me-2 text-primary"></i>Delivery Details</h5>
        <small class="text-muted">{{ isRider ? "Ang mga delivery mo, at ang mga wala pang rider" : "Assign ng rider at status ng bawat delivery" }} · nagre-refresh kada 30s</small>
      </div>
      <div class="d-flex gap-2">
        <div class="btn-group btn-group-sm">
          <button class="btn" :class="scope === 'open' ? 'btn-primary' : 'btn-outline-primary'" @click="setScope('open')">Open</button>
          <button class="btn" :class="scope === 'done' ? 'btn-primary' : 'btn-outline-primary'" @click="setScope('done')">Natapos ngayon</button>
        </div>
        <button class="btn btn-outline-secondary btn-sm" aria-label="I-refresh" @click="load()"><i class="bi bi-arrow-clockwise"></i></button>
      </div>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>

    <!-- Rider: notifications -->
    <div v-if="isRider && pushStatus && pushStatus !== 'disabled'" class="card border-0 shadow-sm mb-3"><div class="card-body py-2 small">
      <div class="d-flex flex-wrap align-items-center gap-2">
        <i class="bi bi-bell fs-5" :class="pushStatus === 'subscribed' ? 'text-success' : 'text-muted'"></i>
        <div class="flex-grow-1">
          <template v-if="pushStatus === 'subscribed'">Naka-on ang notifications sa device na ito.</template>
          <template v-else-if="pushStatus === 'denied'">Naka-block ang notifications. Buksan ito sa settings ng browser.</template>
          <template v-else-if="pushStatus === 'unsupported' && iosNeedsInstall">Sa iPhone: i-tap ang <i class="bi bi-box-arrow-up"></i> Share → <strong>Add to Home Screen</strong>, tapos buksan ang app mula roon para sa notifications (iOS 16.4+).</template>
          <template v-else-if="pushStatus === 'unsupported'">Hindi suportado ng browser na ito ang notifications.</template>
          <template v-else>I-on ang notifications para malaman agad kapag may bagong delivery.</template>
        </div>
        <button v-if="pushStatus === 'default'" class="btn btn-sm btn-primary" :disabled="pushBusy" @click="turnOnPush">I-on</button>
        <template v-if="pushStatus === 'subscribed'">
          <button class="btn btn-sm btn-outline-secondary" @click="testPush">Test</button>
          <button class="btn btn-sm btn-link text-muted" @click="turnOffPush">I-off</button>
        </template>
      </div>
      <div v-if="pushMsg" class="text-muted mt-1">{{ pushMsg }}</div>
    </div></div>

    <!-- Riders summary (staff/admin) -->
    <div v-if="!isRider && riders.length" class="d-flex flex-wrap gap-2 mb-3">
      <div v-for="r in riders" :key="r._id" class="card border-0 shadow-sm"><div class="card-body py-2 px-3 small">
        <div class="fw-semibold"><i class="bi bi-person-badge me-1"></i>{{ r.fullName || r.username }}</div>
        <div class="text-muted">{{ r.open }} open · Cash na hawak: <strong :class="r.cashOnHand > 0 ? 'text-warning-emphasis' : ''">{{ formatPeso(r.cashOnHand) }}</strong></div>
      </div></div>
      <router-link v-if="auth.isAdmin" to="/remittances" class="align-self-center small">Tanggapin ang remittance →</router-link>
    </div>
    <div v-else-if="!isRider && !loading" class="alert alert-info py-2 small">Wala pang RIDER na account. Gumawa sa <router-link to="/users">Manage Users</router-link> (role: RIDER).</div>

    <div v-if="loading" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
    <div v-else-if="!rows.length" class="text-center text-muted py-5 small">Walang delivery.</div>

    <template v-else>
      <template v-for="group in (isRider && scope === 'open' ? [['Akin', mineRows], ['Wala pang rider — pwedeng kunin', unassigned]] : [[null, rows]])" :key="group[0] || 'all'">
        <h6 v-if="group[0]" class="fw-bold small text-muted text-uppercase mt-2">{{ group[0] }} ({{ group[1].length }})</h6>
        <div class="row g-2 mb-2">
          <div v-for="s in group[1]" :key="s._id" class="col-12 col-lg-6">
            <div class="card border-0 shadow-sm h-100" :class="{ 'opacity-75': s.status === 'VOIDED' }">
              <div class="card-body py-2">
                <div class="d-flex justify-content-between align-items-start gap-2">
                  <div class="min-w-0">
                    <div class="fw-semibold">{{ s.customerName }} <span class="text-muted small">{{ saleNoLabel(s.saleNo) }}</span></div>
                    <div class="small"><i class="bi bi-geo-alt me-1"></i>{{ s.delivery.address }}</div>
                    <div class="small text-muted">{{ itemsText(s) }}</div>
                    <div v-if="s.delivery.notes" class="small text-muted"><i class="bi bi-sticky me-1"></i>{{ s.delivery.notes }}</div>
                    <div v-if="s.delivery.scheduledAt" class="small text-warning-emphasis"><i class="bi bi-calendar-event me-1"></i>Para sa {{ fmt(s.delivery.scheduledAt) }}</div>
                  </div>
                  <div class="text-end flex-shrink-0">
                    <span class="badge" :class="STATUS[s.delivery.status]?.cls">{{ STATUS[s.delivery.status]?.label }}</span>
                    <div v-if="s.codDue > 0 && s.delivery.status !== 'DELIVERED'" class="fw-bold mt-1">COD {{ formatPeso(s.codDue) }}</div>
                    <div v-else-if="s.delivery.status === 'DELIVERED' && s.codDue > 0" class="small mt-1">Nakolekta {{ formatPeso(s.delivery.collected) }}</div>
                    <div v-else class="small text-success mt-1">{{ s.paymentStatus === "PAID" ? "Bayad na" : "Utang" }}</div>
                  </div>
                </div>

                <div class="d-flex flex-wrap gap-2 align-items-center mt-2">
                  <a v-if="s.delivery.contact" :href="`tel:${s.delivery.contact}`" class="btn btn-sm btn-outline-success"><i class="bi bi-telephone"></i></a>
                  <a :href="mapUrl(s.delivery.address)" target="_blank" rel="noopener" class="btn btn-sm btn-outline-secondary"><i class="bi bi-map"></i></a>

                  <!-- Staff/Admin: assign -->
                  <select v-if="!isRider && ['PENDING', 'OUT'].includes(s.delivery.status)" class="form-select form-select-sm" style="width: auto;"
                    :value="s.delivery.rider || ''" :disabled="s.delivery.status === 'OUT'" aria-label="Rider" @change="assign(s, $event.target.value)">
                    <option value="">— Walang rider —</option>
                    <option v-for="r in riders" :key="r._id" :value="r._id">{{ r.fullName || r.username }}</option>
                  </select>
                  <span v-else-if="s.delivery.riderName" class="small text-muted"><i class="bi bi-person-badge me-1"></i>{{ s.delivery.riderName }}</span>

                  <div class="ms-auto d-flex gap-2">
                    <button v-if="isRider && !s.delivery.rider && s.delivery.status === 'PENDING'" class="btn btn-sm btn-primary" @click="claim(s)">Kunin</button>
                    <template v-if="(mine(s) || !isRider) && s.delivery.rider">
                      <button v-if="s.delivery.status === 'PENDING'" class="btn btn-sm btn-outline-primary" @click="out(s)">Paalis na</button>
                      <button v-if="['PENDING', 'OUT'].includes(s.delivery.status)" class="btn btn-sm btn-success fw-semibold" @click="openDone(s)">Na-deliver</button>
                    </template>
                    <button v-if="(mine(s) || !isRider) && ['PENDING', 'OUT'].includes(s.delivery.status)" class="btn btn-sm btn-outline-danger"
                      @click="failFor = s; failReason = ''; failErr = ''">Hindi natuloy</button>
                    <button v-if="s.customer && (mine(s) || !isRider)" class="btn btn-sm btn-outline-secondary" :disabled="pinning === s._id"
                      title="I-pin ang lokasyon ng customer (nasa bahay na niya)" @click="pinHere(s)">
                      <span v-if="pinning === s._id" class="spinner-border spinner-border-sm"></span><i v-else class="bi bi-pin-map"></i>
                    </button>
                  </div>
                </div>
                <div v-if="s.delivery.status === 'FAILED'" class="small text-danger mt-1">{{ s.delivery.failReason }}</div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </template>

    <!-- Na-deliver -->
    <AppModal v-if="doneFor" :title="`Na-deliver · ${saleNoLabel(doneFor.saleNo)}`" icon="bi-check2-circle" @close="doneFor = null">
      <div v-if="doneErr" class="alert alert-danger py-2 small">{{ doneErr }}</div>
      <template v-if="doneFor.codDue > 0">
        <div class="d-flex justify-content-between mb-2"><span>Kokolektahin (COD)</span><strong class="fs-5">{{ formatPeso(doneFor.codDue) }}</strong></div>
        <div class="btn-group btn-group-sm w-100 mb-2">
          <button v-for="m in [['CASH', 'Cash'], ['GCASH', 'GCash'], ['BANK', 'Bank']]" :key="m[0]" class="btn"
            :class="done.method === m[0] ? 'btn-primary' : 'btn-outline-primary'" @click="done.method = m[0]">{{ m[1] }}</button>
        </div>
        <input v-if="done.method !== 'CASH'" v-model="done.refNo" type="text" maxlength="60" class="form-control form-control-sm mb-2" placeholder="Ref no." />
        <label class="form-label small fw-semibold mb-0">Nakolekta</label>
        <div class="input-group mb-2">
          <span class="input-group-text">₱</span>
          <input v-model="done.collected" type="number" min="0" step="0.01" class="form-control" />
        </div>
        <div v-if="shortBy > 0" class="alert alert-warning py-1 px-2 small mb-0">
          Kulang {{ formatPeso(shortBy) }} — magiging <strong>utang</strong> ni {{ doneFor.customerName }}.
        </div>
        <div class="form-text">Kung sobra ang inabot ng customer, ibigay ang sukli — ang COD lang ang ilagay dito.</div>
      </template>
      <p v-else class="small mb-0">Bayad na / naka-utang na ito — walang kokolektahin.</p>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="doneFor = null">Cancel</button>
        <button class="btn btn-success btn-sm fw-semibold" @click="submitDone">Na-deliver</button>
      </template>
    </AppModal>

    <!-- Hindi natuloy -->
    <AppModal v-if="failFor" :title="`Hindi natuloy · ${saleNoLabel(failFor.saleNo)}`" icon="bi-x-octagon" @close="failFor = null">
      <div v-if="failErr" class="alert alert-danger py-2 small">{{ failErr }}</div>
      <p class="small">Kakanselahin ang benta at ibabalik sa inventory ang mga cylinder.</p>
      <label class="form-label small fw-semibold">Dahilan *</label>
      <input v-model="failReason" type="text" maxlength="150" class="form-control form-control-sm" list="failReasons" />
      <datalist id="failReasons"><option value="Walang tao sa bahay" /><option value="Ayaw na ng customer" /><option value="Maling address" /></datalist>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="failFor = null">Cancel</button>
        <button class="btn btn-danger btn-sm" :disabled="failReason.trim().length < 3" @click="submitFail">Kanselahin</button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.min-w-0 { min-width: 0; }
</style>
