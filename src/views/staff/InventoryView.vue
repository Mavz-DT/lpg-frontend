<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import SearchBox from "../../components/SearchBox.vue";
import { matches } from "../../utils/search.js";
import { formatPeso } from "../../composables/useMoney.js";

const auth = useAuthStore();
const rows = ref([]);
const totals = ref({ fullQty: 0, emptyQty: 0, customerHeldQty: 0, total: 0, lowStock: 0 });
// Halaga ng stock (ADMIN lang; null kapag hindi admin)
const value = ref(null);
// Kulay ng margin: lugi = pula, manipis (<10%) = dilaw, ayos = berde
const marginCls = (m) => (m < 0 ? "bg-danger-subtle text-danger" : m < 10 ? "bg-warning-subtle text-warning-emphasis" : "bg-success-subtle text-success");
const money = (v) => (v === null || v === undefined ? "—" : formatPeso(v));
const loading = ref(true);
const error = ref("");
const flash = ref("");

const fmtDate = (d) =>
  new Date(d).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });

const MOVE_LABEL = {
  RECEIVE_REFILLER_EXCHANGE: { label: "Refiller exchange", cls: "bg-primary-subtle text-primary border border-primary-subtle" },
  RECEIVE_NEW_CYLINDERS: { label: "Bagong tangke / stock", cls: "bg-success-subtle text-success border border-success-subtle" },
  ADJUST: { label: "Adjustment", cls: "bg-warning-subtle text-warning-emphasis border border-warning-subtle" },
  SALE: { label: "Benta", cls: "bg-secondary-subtle text-secondary border border-secondary-subtle" },
  SALE_VOID: { label: "Void ng benta", cls: "bg-danger-subtle text-danger border border-danger-subtle" },
  SALE_STOCK_CORRECTION: { label: "Stock correction (POS)", cls: "bg-info-subtle text-info-emphasis border border-info-subtle" },
  PURCHASE_VOID: { label: "Void ng pagbili", cls: "bg-danger-subtle text-danger border border-danger-subtle" },
  PURCHASE_EDIT: { label: "Edit ng pagbili", cls: "bg-warning-subtle text-warning-emphasis border border-warning-subtle" },
  INSTALLMENT_COMPLETE: { label: "Hulugan: bayad na", cls: "bg-primary-subtle text-primary border border-primary-subtle" },
  INSTALLMENT_REOPEN: { label: "Hulugan: binuksan ulit", cls: "bg-warning-subtle text-warning-emphasis border border-warning-subtle" },
  INSTALLMENT_REPOSSESS: { label: "Hulugan: binawi", cls: "bg-dark text-white" },
  OPENING_LOAN: { label: "Opening (hiniram)", cls: "bg-light text-dark border" },
  LOAN_QTY_EDIT: { label: "Edit ng hiniram", cls: "bg-warning-subtle text-warning-emphasis border border-warning-subtle" },
  TRANSFER_OUT: { label: "Lipat palabas (branch)", cls: "bg-info-subtle text-info-emphasis border border-info-subtle" },
  TRANSFER_IN: { label: "Lipat papasok (branch)", cls: "bg-success-subtle text-success border border-success-subtle" },
  TRANSFER_VOID: { label: "Void ng lipat", cls: "bg-danger-subtle text-danger border border-danger-subtle" },
};
const signed = (n) => (n > 0 ? `+${n}` : String(n));
const isAcc = (r) => r?.kind === "ACCESSORY";
// Search ng product (brand, size, code)
const q = ref("");
const shown = computed(() => rows.value.filter((r) => matches(q.value, r.brand, r.size, r.code, r.barcode, isAcc(r) ? "accessory" : "")));
// Unang accessory sa listahan → may header na "Accessories"
const firstAcc = computed(() => shown.value.find(isAcc)?.product);

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const { data } = await api.get("/inventory");
    rows.value = data.rows;
    totals.value = data.totals;
    value.value = data.value || null;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
  loadMoves();
}

function notify(msg) {
  flash.value = msg;
  setTimeout(() => { if (flash.value === msg) flash.value = ""; }, 4000);
}

// ===================== Movements =====================
const moves = ref([]);
const moveFilter = ref("");
const movesLoading = ref(false);
async function loadMoves() {
  movesLoading.value = true;
  try {
    const { data } = await api.get("/inventory/movements", { params: { limit: 50, ...(moveFilter.value ? { product: moveFilter.value } : {}) } });
    moves.value = data;
  } catch { /* hayaan */ } finally {
    movesLoading.value = false;
  }
}

// ===================== Receive =====================
const recvOpen = ref(false);
const recvErr = ref("");
const recvBusy = ref(false);
const recv = reactive({ type: "REFILLER_EXCHANGE", refNo: "", note: "", items: [] });

function openReceive() {
  Object.assign(recv, { type: "REFILLER_EXCHANGE", refNo: "", note: "", items: [{ productId: "", qty: 1 }] });
  recvErr.value = "";
  recvOpen.value = true;
}
const rowOf = (id) => rows.value.find((r) => r.product === id);
// Refiller exchange = tangke lang; tanggalin ang napiling accessory kapag lumipat doon
watch(() => recv.type, (t) => {
  if (t !== "REFILLER_EXCHANGE") return;
  for (const it of recv.items) if (isAcc(rowOf(it.productId))) it.productId = "";
});
const recvPreview = computed(() =>
  recv.items.filter((i) => i.productId && i.qty > 0).map((i) => {
    const r = rowOf(i.productId);
    const ex = recv.type === "REFILLER_EXCHANGE";
    return {
      label: `${r.brand} ${r.size}`,
      acc: isAcc(r),
      full: `${r.fullQty} → ${r.fullQty + i.qty}`,
      empty: ex ? `${r.emptyQty} → ${r.emptyQty - i.qty}` : `${r.emptyQty}`,
      short: ex && r.emptyQty < i.qty,
    };
  })
);
async function submitReceive() {
  recvErr.value = "";
  const items = recv.items.filter((i) => i.productId).map((i) => ({ productId: i.productId, qty: Number(i.qty) }));
  if (!items.length) { recvErr.value = "Pumili ng product."; return; }
  recvBusy.value = true;
  try {
    await api.post("/inventory/receive", { type: recv.type, refNo: recv.refNo, note: recv.note, items });
    recvOpen.value = false;
    notify("Natanggap ang stock.");
    await load();
  } catch (e) {
    recvErr.value = errMsg(e, "Hindi ma-save.");
  } finally {
    recvBusy.value = false;
  }
}

// ===================== Adjust (ADMIN) =====================
const adjOpen = ref(false);
const adjErr = ref("");
const adjBusy = ref(false);
const adj = reactive({ productId: "", fullDelta: 0, emptyDelta: 0, reason: "" });
const ADJ_REASONS = ["Paunang bilang (opening stock)", "Recount / physical count", "Sira / na-condemn na cylinder", "Nawala"];

watch(() => adj.productId, () => { if (isAcc(rowOf(adj.productId))) adj.emptyDelta = 0; });
function openAdjust(r) {
  Object.assign(adj, { productId: r?.product || "", fullDelta: 0, emptyDelta: 0, reason: "" });
  adjErr.value = "";
  adjOpen.value = true;
}
const adjRow = computed(() => rowOf(adj.productId));
async function submitAdjust() {
  adjErr.value = "";
  adjBusy.value = true;
  try {
    await api.post("/inventory/adjust", { ...adj, fullDelta: Number(adj.fullDelta) || 0, emptyDelta: Number(adj.emptyDelta) || 0 });
    adjOpen.value = false;
    notify("Na-adjust ang inventory.");
    await load();
  } catch (e) {
    adjErr.value = errMsg(e, "Hindi ma-save.");
  } finally {
    adjBusy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="inventory-page pb-4">
    <!-- Header Section -->
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
      <div class="d-flex align-items-center gap-3">
        <div class="header-icon bg-primary bg-opacity-10 text-primary rounded-3 d-flex align-items-center justify-content-center">
          <i class="bi bi-box-seam fs-4"></i>
        </div>
        <div>
          <h4 class="fw-bold mb-0 text-dark">Inventory</h4>
          <p class="text-muted small mb-0">Bilang ng cylinders kada brand × size, at stock ng accessories</p>
        </div>
      </div>
      <div class="d-flex gap-2">
        <button
          v-if="auth.isAdmin"
          class="btn btn-outline-warning btn-sm px-3 py-2 fw-semibold rounded-3 shadow-xs"
          :disabled="!rows.length"
          @click="openAdjust()"
        >
          <i class="bi bi-sliders me-1"></i>Adjust
        </button>
        <button
          class="btn btn-primary btn-sm px-3 py-2 fw-semibold rounded-3 shadow-sm"
          :disabled="!rows.length"
          @click="openReceive"
        >
          <i class="bi bi-truck me-1"></i>Tanggap ng Stock
        </button>
      </div>
    </div>

    <!-- Alerts -->
    <div v-if="error" class="alert alert-danger border-0 shadow-sm rounded-3 py-2 px-3 small d-flex align-items-center gap-2">
      <i class="bi bi-exclamation-circle-fill"></i>
      <span>{{ error }}</span>
    </div>
    <div v-if="flash" class="alert alert-success border-0 shadow-sm rounded-3 py-2 px-3 small d-flex align-items-center gap-2">
      <i class="bi bi-check-circle-fill"></i>
      <span>{{ flash }}</span>
    </div>

    <!-- KPI Totals Cards -->
    <div class="row g-3 mb-3">
      <div
        v-for="c in [
          { k: 'fullQty', label: 'Full', icon: 'bi-fire', bg: 'bg-success-subtle', text: 'text-success' },
          { k: 'emptyQty', label: 'Empty', icon: 'bi-circle', bg: 'bg-secondary-subtle', text: 'text-secondary' },
          { k: 'customerHeldQty', label: 'Nasa Customer', icon: 'bi-person-check', bg: 'bg-info-subtle', text: 'text-info-emphasis' },
          { k: 'total', label: 'Kabuuan (pag-aari)', icon: 'bi-collection', bg: 'bg-primary-subtle', text: 'text-primary' },
        ]"
        :key="c.k"
        class="col-6 col-lg-3"
      >
        <div class="card border-0 shadow-sm rounded-4 h-100 stat-card">
          <div class="card-body p-3 d-flex align-items-center justify-content-between">
            <div>
              <div class="text-muted small fw-semibold mb-1">{{ c.label }}</div>
              <div class="fs-3 fw-bold text-dark lh-1">{{ totals[c.k] }}</div>
            </div>
            <div :class="['stat-icon rounded-3 d-flex align-items-center justify-content-center', c.bg, c.text]">
              <i :class="['bi', c.icon, 'fs-5']"></i>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Halaga ng Stock (ADMIN lang) -->
    <div v-if="value" class="row g-3 mb-4">
      <div class="col-12 col-md-6">
        <div class="card border-0 shadow-sm rounded-4 h-100 bg-white">
          <div class="card-body p-3">
            <div class="d-flex align-items-start justify-content-between">
              <div>
                <span class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle mb-2">
                  <i class="bi bi-wallet2 me-1"></i>Total Acquired Value (Puhunan)
                </span>
                <div class="fs-3 fw-bold text-dark">{{ formatPeso(value.acquired) }}</div>
                <small class="text-muted d-block mt-1">Full qty × Acquired Cost (lahat ng items)</small>
              </div>
              <div class="stat-icon bg-warning-subtle text-warning-emphasis rounded-3 d-flex align-items-center justify-content-center">
                <i class="bi bi-tag fs-5"></i>
              </div>
            </div>
            <div v-if="value.noCost" class="alert alert-warning border-0 py-1 px-2 small mt-2 mb-0 rounded-2">
              <i class="bi bi-exclamation-triangle-fill me-1"></i>{{ value.noCost }} item na may stock pero walang puhunan — hindi kasama.
              <router-link to="/pricing" class="fw-semibold text-decoration-underline">Ilagay sa Products &amp; Pricing</router-link>
            </div>
          </div>
        </div>
      </div>
      <div class="col-12 col-md-6">
        <div class="card border-0 shadow-sm rounded-4 h-100 bg-white">
          <div class="card-body p-3">
            <div class="d-flex align-items-start justify-content-between">
              <div>
                <span class="badge bg-success-subtle text-success border border-success-subtle mb-2">
                  <i class="bi bi-cash-stack me-1"></i>Total Sales Value (Potensyal)
                </span>
                <div class="fs-3 fw-bold text-success">{{ formatPeso(value.sales) }}</div>
                <small class="text-muted d-block mt-1">Full qty × Sales Value (lahat ng items)</small>
              </div>
              <div class="stat-icon bg-success-subtle text-success rounded-3 d-flex align-items-center justify-content-center">
                <i class="bi bi-graph-up-arrow fs-5"></i>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="col-12 mt-1">
        <div class="d-flex align-items-center gap-1 text-muted small px-1">
          <i class="bi bi-info-circle"></i>
          <span>Batay sa Full lang (laman na gas, presyo ng Refill/Swap; accessories kada piraso). Hindi kasama ang empty at ang halaga ng tangke mismo.</span>
        </div>
      </div>
    </div>

    <!-- Main Inventory Table -->
    <div class="card border-0 shadow-sm rounded-4 overflow-hidden mb-4">
      <div class="card-header bg-white border-bottom py-3 px-3 d-flex flex-wrap align-items-center gap-2">
        <span class="fw-bold text-dark small text-uppercase tracking-wider me-auto">
          <i class="bi bi-grid-3x3-gap me-1 text-primary"></i>Kasalukuyang Stock
        </span>
        <SearchBox v-if="rows.length" id="invSearch" v-model="q" placeholder="Hanapin ang product..." label="Hanapin ang product" />
        <span v-if="rows.length" class="badge bg-light text-muted border fw-normal">{{ q.trim() ? `${shown.length} sa ${rows.length}` : rows.length }} items</span>
      </div>
      <div class="card-body p-0">
        <div v-if="loading" class="text-center text-muted py-5">
          <div class="spinner-border text-primary mb-2" role="status"></div>
          <div class="small">Kinukuha ang inventory...</div>
        </div>
        <div v-else-if="!rows.length" class="text-center text-muted py-5">
          <i class="bi bi-box2 fs-1 d-block mb-2 opacity-50"></i>
          <p class="small mb-2">Wala pang product sa listahan.</p>
          <router-link v-if="auth.isAdmin" to="/pricing" class="btn btn-sm btn-primary rounded-3">
            Magdagdag sa Products &amp; Pricing
          </router-link>
        </div>
        <div v-else-if="!shown.length" class="text-center text-muted py-5 small">
          Walang product na tugma sa "{{ q }}". <button class="btn btn-link btn-sm p-0 align-baseline" @click="q = ''">I-clear</button>
        </div>
        <div v-else class="table-responsive">
          <table class="table table-hover align-middle mb-0 small custom-table">
            <thead>
              <tr class="table-light text-muted text-uppercase" style="font-size: 0.72rem; letter-spacing: 0.04em;">
                <th class="ps-3 py-2">Product</th>
                <th class="text-center py-2">Full</th>
                <th class="text-center py-2">Empty</th>
                <th class="text-center py-2">Nasa Customer</th>
                <th class="text-center py-2">Kabuuan</th>
                <template v-if="value">
                  <th class="text-end py-2">Acq. Cost</th>
                  <th class="text-end py-2">Sales Val.</th>
                  <th class="text-end py-2">Total (Acq/Sales)</th>
                  <th class="text-end py-2" title="(Sales Value − Acq. Cost) ÷ Sales Value">Margin</th>
                </template>
                <th v-if="auth.isAdmin" class="pe-3 py-2 text-end">Aksyon</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="r in shown" :key="r.product">
                <tr v-if="r.product === firstAcc" class="section-divider">
                  <td :colspan="(auth.isAdmin ? 6 : 5) + (value ? 4 : 0)" class="ps-3 py-2 fw-semibold small text-secondary bg-light">
                    <i class="bi bi-tools me-1 text-primary"></i>Accessories
                    <span class="fw-normal text-muted ms-1">(stock kada piraso; hindi kasama sa bilang ng tangke sa itaas)</span>
                  </td>
                </tr>
                <tr :class="{ 'bg-danger-subtle bg-opacity-10': r.lowStock }">
                  <td class="ps-3 py-2">
                    <div class="d-flex align-items-center flex-wrap gap-1">
                      <span class="fw-bold text-dark">{{ r.brand }}</span>
                      <span class="badge bg-primary-subtle text-primary fw-semibold">{{ r.size }}</span>
                      <span v-if="r.lowStock" class="badge bg-danger-subtle text-danger border border-danger-subtle ms-1">
                        <i class="bi bi-exclamation-circle me-1"></i>Low stock
                      </span>
                    </div>
                  </td>
                  <td class="text-center py-2">
                    <span
                      class="badge rounded-pill px-2 py-1 fw-bold fs-6-sm"
                      :class="r.fullQty < 0 ? 'bg-danger text-white' : r.lowStock ? 'bg-danger-subtle text-danger' : 'bg-success-subtle text-success'"
                      :title="r.fullQty < 0 ? 'Negative: mas marami ang nabenta kaysa naka-record. I-input ang Purchase Order / Tanggap ng Stock.' : undefined"
                    >
                      {{ r.fullQty }}<span v-if="isAcc(r)" class="fw-normal small ms-1">pcs</span>
                    </span>
                    <div v-if="r.fullQty < 0" class="text-danger text-nowrap" style="font-size: 0.65rem;">I-input ang PO</div>
                  </td>
                  <td class="text-center py-2 text-secondary fw-medium">{{ isAcc(r) ? "—" : r.emptyQty }}</td>
                  <td class="text-center py-2 text-info-emphasis fw-medium">{{ isAcc(r) ? "—" : r.customerHeldQty }}</td>
                  <td class="text-center py-2 fw-bold text-dark">{{ isAcc(r) ? "—" : r.total }}</td>
                  <template v-if="value">
                    <td class="text-end py-2 text-muted">{{ money(r.acqCost) }}</td>
                    <td class="text-end py-2 text-muted">{{ money(r.salesValue) }}</td>
                    <td class="text-end py-2 text-nowrap">
                      <div class="fw-semibold text-dark">{{ money(r.acqTotal) }}</div>
                      <div class="text-success fw-medium" style="font-size: 0.72rem;">{{ money(r.salesTotal) }}</div>
                    </td>
                    <td class="text-end py-2 text-nowrap">
                      <template v-if="r.marginPct !== null">
                        <span class="badge fw-semibold" :class="marginCls(r.marginPct)">{{ r.marginPct.toFixed(1) }}%</span>
                        <div class="text-muted" style="font-size: 0.72rem;">{{ money(r.unitProfit) }} / {{ isAcc(r) ? "pc" : "tangke" }}</div>
                      </template>
                      <span v-else class="text-muted" title="Walang puhunan o presyo">—</span>
                    </td>
                  </template>
                  <td v-if="auth.isAdmin" class="pe-3 py-2 text-end">
                    <button
                      class="btn btn-sm btn-light border text-warning-emphasis hover-warning"
                      title="Adjust stock"
                      @click="openAdjust(r)"
                    >
                      <i class="bi bi-sliders"></i>
                    </button>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Movements / Audit Log -->
    <div class="card border-0 shadow-sm rounded-4 overflow-hidden">
      <div class="card-header bg-white d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 py-3 border-bottom">
        <div class="d-flex align-items-center gap-2">
          <i class="bi bi-clock-history text-primary"></i>
          <h6 class="fw-bold mb-0 small text-uppercase tracking-wider text-dark">Mga Galaw (Audit Log)</h6>
        </div>
        <select v-model="moveFilter" class="form-select form-select-sm rounded-3" style="max-width: 230px;" @change="loadMoves">
          <option value="">Lahat ng product</option>
          <option v-for="r in rows" :key="r.product" :value="r.product">{{ r.brand }} {{ r.size }}</option>
        </select>
      </div>
      <div class="card-body p-0">
        <div v-if="movesLoading" class="text-center text-muted py-4">
          <span class="spinner-border spinner-border-sm text-primary me-2"></span>
          <span class="small">Sinusuri ang history...</span>
        </div>
        <div v-else-if="!moves.length" class="text-center text-muted py-4 small">
          <i class="bi bi-inbox fs-4 d-block mb-1 opacity-50"></i>
          Wala pang naitalang galaw.
        </div>
        <div v-else class="table-responsive">
          <table class="table table-hover table-sm align-middle mb-0 small custom-table">
            <thead>
              <tr class="table-light text-muted text-uppercase" style="font-size: 0.7rem; letter-spacing: 0.04em;">
                <th class="ps-3 py-2">Kailan</th>
                <th class="py-2">Product</th>
                <th class="py-2">Uri</th>
                <th class="text-center py-2">Full</th>
                <th class="text-center py-2">Empty</th>
                <th class="py-2">Ref / Note</th>
                <th class="pe-3 py-2">Sino</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="m in moves" :key="m._id">
                <td class="ps-3 py-2 text-nowrap text-muted">{{ fmtDate(m.at) }}</td>
                <td class="py-2 text-nowrap fw-semibold text-dark">{{ m.brand }} {{ m.size }}</td>
                <td class="py-2">
                  <span class="badge rounded-pill fw-medium" :class="MOVE_LABEL[m.type]?.cls || 'bg-light text-dark border'">
                    {{ MOVE_LABEL[m.type]?.label || m.type }}
                  </span>
                </td>
                <td class="text-center py-2 text-nowrap">
                  <span v-if="m.fullDelta" class="fw-bold" :class="m.fullDelta > 0 ? 'text-success' : 'text-danger'">
                    {{ signed(m.fullDelta) }}
                  </span>
                  <span class="text-muted"> = {{ m.fullAfter }}</span>
                </td>
                <td class="text-center py-2 text-nowrap">
                  <span v-if="m.emptyDelta" class="fw-bold" :class="m.emptyDelta > 0 ? 'text-success' : 'text-danger'">
                    {{ signed(m.emptyDelta) }}
                  </span>
                  <span class="text-muted"> = {{ m.emptyAfter }}</span>
                </td>
                <td class="py-2 text-muted">{{ [m.refNo, m.note].filter(Boolean).join(" · ") || "—" }}</td>
                <td class="pe-3 py-2">
                  <span class="badge bg-light text-secondary border fw-normal">
                    <i class="bi bi-person me-1"></i>{{ m.username }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ===== Receive Modal ===== -->
    <AppModal v-if="recvOpen" title="Tanggap ng Stock" icon="bi-truck" size="modal-lg" @close="recvOpen = false">
      <div v-if="recvErr" class="alert alert-danger border-0 py-2 small rounded-3">
        <i class="bi bi-exclamation-triangle-fill me-1"></i>{{ recvErr }}
      </div>

      <div class="btn-group w-100 mb-3 shadow-xs" role="group">
        <input id="tRefiller" v-model="recv.type" type="radio" class="btn-check" value="REFILLER_EXCHANGE" />
        <label class="btn btn-outline-primary py-2 fw-semibold small" for="tRefiller">
          <i class="bi bi-arrow-left-right me-1"></i>Refiller exchange <span class="d-none d-sm-inline fw-normal">(empty → full)</span>
        </label>
        <input id="tNew" v-model="recv.type" type="radio" class="btn-check" value="NEW_CYLINDERS" />
        <label class="btn btn-outline-success py-2 fw-semibold small" for="tNew">
          <i class="bi bi-plus-circle me-1"></i>Bagong tangke / accessories
        </label>
      </div>

      <div class="alert alert-light border small text-muted py-2 px-3 rounded-3 mb-3">
        <i class="bi bi-info-circle text-primary me-1"></i>
        <template v-if="recv.type === 'REFILLER_EXCHANGE'">Ibinigay ang empties sa refiller, tinanggap ang full: <strong class="text-dark">FULL +N, EMPTY −N</strong>.</template>
        <template v-else>Bagong cylinders (hal. pamalit sa naibenta sa New Set) o bagong stock ng accessories: <strong class="text-dark">FULL/stock +N</strong> lang.</template>
      </div>

      <div class="mb-2">
        <label class="form-label small fw-bold text-secondary mb-1">Mga Product</label>
        <div v-for="(it, i) in recv.items" :key="i" class="d-flex gap-2 mb-2 align-items-center">
          <select v-model="it.productId" class="form-select form-select-sm rounded-3">
            <option value="" disabled>Piliin ang product…</option>
            <option
              v-for="r in rows"
              :key="r.product"
              :value="r.product"
              :disabled="recv.items.some((x, j) => j !== i && x.productId === r.product) || (isAcc(r) && recv.type === 'REFILLER_EXCHANGE')"
            >
              {{ r.brand }} {{ r.size }} {{ isAcc(r) ? `(Stock ${r.fullQty})` : `(Full ${r.fullQty} · Empty ${r.emptyQty})` }}
            </option>
          </select>
          <input
            v-model.number="it.qty"
            type="number"
            min="1"
            step="1"
            class="form-control form-control-sm rounded-3 text-center fw-semibold"
            style="max-width: 95px;"
            aria-label="Dami"
            placeholder="Qty"
          />
          <button
            class="btn btn-sm btn-outline-danger rounded-3"
            :disabled="recv.items.length === 1"
            aria-label="Tanggalin"
            @click="recv.items.splice(i, 1)"
          >
            <i class="bi bi-trash"></i>
          </button>
        </div>
        <button class="btn btn-sm btn-outline-primary rounded-3 mt-1" @click="recv.items.push({ productId: '', qty: 1 })">
          <i class="bi bi-plus-lg me-1"></i>Isa pang product
        </button>
      </div>

      <div class="row g-2 mt-2 pt-2 border-top">
        <div class="col-sm-5">
          <label class="form-label small fw-semibold text-secondary">Ref No. (DR / resibo)</label>
          <input v-model="recv.refNo" type="text" maxlength="60" class="form-control form-control-sm rounded-3" placeholder="Hal. DR-1024" />
        </div>
        <div class="col-sm-7">
          <label class="form-label small fw-semibold text-secondary">Note</label>
          <input v-model="recv.note" type="text" maxlength="200" class="form-control form-control-sm rounded-3" placeholder="Opsyonal na detalye..." />
        </div>
      </div>

      <div v-if="recvPreview.length" class="mt-3 p-3 bg-light border rounded-3 small">
        <div class="fw-bold text-uppercase text-muted mb-2" style="font-size: 0.7rem; letter-spacing: 0.04em;">
          <i class="bi bi-eye me-1"></i>Preview ng Pagbabago
        </div>
        <div
          v-for="p in recvPreview"
          :key="p.label"
          class="d-flex align-items-center justify-content-between py-1 border-bottom border-light-subtle last-no-border"
          :class="p.short ? 'text-danger fw-semibold' : 'text-dark'"
        >
          <span>{{ p.label }}</span>
          <span>
            <template v-if="p.acc">Stock: <strong>{{ p.full }}</strong></template>
            <template v-else>Full: <strong>{{ p.full }}</strong> · Empty: <strong>{{ p.empty }}</strong></template>
            <span v-if="p.short" class="badge bg-danger ms-1">Kulang ang empties</span>
          </span>
        </div>
      </div>

      <template #footer>
        <button class="btn btn-light border btn-sm px-3 rounded-3" @click="recvOpen = false">Cancel</button>
        <button
          class="btn btn-primary btn-sm px-4 fw-semibold rounded-3"
          :disabled="recvBusy || recvPreview.some((p) => p.short)"
          @click="submitReceive"
        >
          <span v-if="recvBusy" class="spinner-border spinner-border-sm me-1"></span>Save
        </button>
      </template>
    </AppModal>

    <!-- ===== Adjust Modal ===== -->
    <AppModal v-if="adjOpen" title="Inventory Adjustment" icon="bi-sliders" @close="adjOpen = false">
      <div v-if="adjErr" class="alert alert-danger border-0 py-2 small rounded-3">
        <i class="bi bi-exclamation-triangle-fill me-1"></i>{{ adjErr }}
      </div>

      <div class="mb-3">
        <label class="form-label small fw-semibold text-secondary">Product</label>
        <select v-model="adj.productId" class="form-select form-select-sm rounded-3">
          <option value="" disabled>Piliin…</option>
          <option v-for="r in rows" :key="r.product" :value="r.product">{{ r.brand }} {{ r.size }}</option>
        </select>
      </div>

      <div class="row g-3 mb-3">
        <div :class="isAcc(adjRow) ? 'col-12' : 'col-6'">
          <div class="p-2 border rounded-3 bg-light">
            <label class="form-label small fw-bold text-secondary mb-1">{{ isAcc(adjRow) ? "STOCK" : "FULL" }} (+ / −)</label>
            <input v-model.number="adj.fullDelta" type="number" step="1" class="form-control form-control-sm rounded-3 fw-bold" />
            <div v-if="adjRow" class="form-text fw-semibold text-primary mt-1">
              {{ adjRow.fullQty }} → {{ adjRow.fullQty + (Number(adj.fullDelta) || 0) }}
            </div>
          </div>
        </div>
        <div v-if="!isAcc(adjRow)" class="col-6">
          <div class="p-2 border rounded-3 bg-light">
            <label class="form-label small fw-bold text-secondary mb-1">EMPTY (+ / −)</label>
            <input v-model.number="adj.emptyDelta" type="number" step="1" class="form-control form-control-sm rounded-3 fw-bold" />
            <div v-if="adjRow" class="form-text fw-semibold text-secondary mt-1">
              {{ adjRow.emptyQty }} → {{ adjRow.emptyQty + (Number(adj.emptyDelta) || 0) }}
            </div>
          </div>
        </div>
      </div>

      <div>
        <label class="form-label small fw-semibold text-secondary">Dahilan <span class="text-danger">*</span></label>
        <input
          v-model="adj.reason"
          type="text"
          maxlength="200"
          list="adjReasons"
          class="form-control form-control-sm rounded-3"
          placeholder="Pumili o mag-type ng dahilan..."
        />
        <datalist id="adjReasons"><option v-for="r in ADJ_REASONS" :key="r" :value="r" /></datalist>
      </div>

      <template #footer>
        <button class="btn btn-light border btn-sm px-3 rounded-3" @click="adjOpen = false">Cancel</button>
        <button
          class="btn btn-warning btn-sm px-4 fw-semibold rounded-3"
          :disabled="adjBusy || !adj.productId || adj.reason.trim().length < 3"
          @click="submitAdjust"
        >
          <span v-if="adjBusy" class="spinner-border spinner-border-sm me-1"></span>Save
        </button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.header-icon {
  width: 46px;
  height: 46px;
}

.stat-icon {
  width: 42px;
  height: 42px;
  flex-shrink: 0;
}

.stat-card {
  transition: transform 0.15s ease, box-shadow 0.15s ease;
}

.stat-card:hover {
  transform: translateY(-2px);
}

.custom-table tbody tr {
  transition: background-color 0.12s ease;
}

.hover-warning:hover {
  background-color: var(--bs-warning-bg-subtle);
  border-color: var(--bs-warning-border-subtle);
}

.tracking-wider {
  letter-spacing: 0.05em;
}

.fs-6-sm {
  font-size: 0.85rem;
}

.last-no-border:last-child {
  border-bottom: none !important;
}
</style>