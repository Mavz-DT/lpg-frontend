<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import { formatPeso } from "../../composables/useMoney.js";

const auth = useAuthStore();
const rows = ref([]);
const totals = ref({ fullQty: 0, emptyQty: 0, customerHeldQty: 0, total: 0, lowStock: 0 });
// Halaga ng stock (ADMIN lang; null kapag hindi admin)
const value = ref(null);
const money = (v) => (v === null || v === undefined ? "—" : formatPeso(v));
const loading = ref(true);
const error = ref("");
const flash = ref("");

const fmtDate = (d) =>
  new Date(d).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });

const MOVE_LABEL = {
  RECEIVE_REFILLER_EXCHANGE: { label: "Refiller exchange", cls: "text-bg-primary" },
  RECEIVE_NEW_CYLINDERS: { label: "Bagong tangke / stock", cls: "text-bg-success" },
  ADJUST: { label: "Adjustment", cls: "text-bg-warning" },
  SALE: { label: "Benta", cls: "text-bg-secondary" },
  SALE_VOID: { label: "Void ng benta", cls: "text-bg-danger" },
  SALE_STOCK_CORRECTION: { label: "Stock correction (POS)", cls: "text-bg-info" },
  PURCHASE_VOID: { label: "Void ng pagbili", cls: "text-bg-danger" },
  INSTALLMENT_COMPLETE: { label: "Hulugan: bayad na", cls: "text-bg-primary" },
  INSTALLMENT_REOPEN: { label: "Hulugan: binuksan ulit", cls: "text-bg-warning" },
  INSTALLMENT_REPOSSESS: { label: "Hulugan: binawi", cls: "text-bg-dark" },
  OPENING_LOAN: { label: "Opening (hiniram)", cls: "text-bg-light" },
};
const signed = (n) => (n > 0 ? `+${n}` : String(n));
const isAcc = (r) => r?.kind === "ACCESSORY";
// Unang accessory sa listahan → may header na "Accessories"
const firstAcc = computed(() => rows.value.find(isAcc)?.product);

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
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-box-seam me-2 text-primary"></i>Inventory</h5>
        <small class="text-muted">Bilang ng cylinders kada brand × size, at stock ng accessories</small>
      </div>
      <div class="d-flex gap-2">
        <button v-if="auth.isAdmin" class="btn btn-outline-warning btn-sm fw-semibold" :disabled="!rows.length" @click="openAdjust()">
          <i class="bi bi-sliders me-1"></i>Adjust
        </button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="!rows.length" @click="openReceive">
          <i class="bi bi-truck me-1"></i>Tanggap ng Stock
        </button>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>

    <!-- Totals -->
    <div class="row g-2 mb-3">
      <div v-for="c in [
        { k: 'fullQty', label: 'Full', icon: 'bi-fire', color: 'success' },
        { k: 'emptyQty', label: 'Empty', icon: 'bi-circle', color: 'secondary' },
        { k: 'customerHeldQty', label: 'Nasa Customer', icon: 'bi-person-check', color: 'info' },
        { k: 'total', label: 'Kabuuan (pag-aari)', icon: 'bi-collection', color: 'primary' },
      ]" :key="c.k" class="col-6 col-lg-3">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body py-2">
            <small class="text-muted fw-semibold"><i :class="['bi', c.icon, `text-${c.color}`, 'me-1']"></i>{{ c.label }}</small>
            <div class="fs-4 fw-bold">{{ totals[c.k] }}</div>
          </div>
        </div>
      </div>
    </div>

    <!-- Halaga ng stock (ADMIN lang) -->
    <div v-if="value" class="row g-2 mb-3">
      <div class="col-12 col-md-6">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body py-2">
            <small class="text-muted fw-semibold"><i class="bi bi-wallet2 text-warning me-1"></i>Total Acquired Value (Puhunan)</small>
            <div class="fs-4 fw-bold">{{ formatPeso(value.acquired) }}</div>
            <small class="text-muted">Full qty × Acquired Cost (lahat ng items)</small>
            <div v-if="value.noCost" class="small text-warning-emphasis mt-1">
              <i class="bi bi-exclamation-triangle me-1"></i>{{ value.noCost }} item na may stock pero walang puhunan — hindi kasama.
              <router-link to="/pricing">Ilagay sa Products &amp; Pricing</router-link>
            </div>
          </div>
        </div>
      </div>
      <div class="col-12 col-md-6">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body py-2">
            <small class="text-muted fw-semibold"><i class="bi bi-cash-stack text-success me-1"></i>Total Sales Value (Potensyal)</small>
            <div class="fs-4 fw-bold">{{ formatPeso(value.sales) }}</div>
            <small class="text-muted">Full qty × Sales Value (lahat ng items)</small>
          </div>
        </div>
      </div>
      <div class="col-12"><small class="text-muted">Batay sa Full lang (laman na gas, presyo ng Refill/Swap; accessories kada piraso). Hindi kasama ang empty at ang halaga ng tangke mismo.</small></div>
    </div>

    <div class="card border-0 shadow-sm mb-3">
      <div class="card-body p-0">
        <div v-if="loading" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
        <div v-else-if="!rows.length" class="text-center text-muted py-5 small">
          Wala pang product. <router-link v-if="auth.isAdmin" to="/pricing">Magdagdag sa Products &amp; Pricing</router-link>
        </div>
        <div v-else class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr>
                <th>Product</th>
                <th class="text-center">Full</th>
                <th class="text-center">Empty</th>
                <th class="text-center">Nasa Customer</th>
                <th class="text-center">Kabuuan</th>
                <template v-if="value">
                  <th class="text-end">Acq. Cost</th>
                  <th class="text-end">Sales Val.</th>
                  <th class="text-end">Total (Acq/Sales)</th>
                </template>
                <th v-if="auth.isAdmin"></th>
              </tr>
            </thead>
            <tbody>
              <template v-for="r in rows" :key="r.product">
              <tr v-if="r.product === firstAcc" class="table-light">
                <td :colspan="(auth.isAdmin ? 6 : 5) + (value ? 3 : 0)" class="fw-semibold small text-muted">
                  <i class="bi bi-tools me-1"></i>Accessories <span class="fw-normal">(stock kada piraso; hindi kasama sa bilang ng tangke sa itaas)</span>
                </td>
              </tr>
              <tr>
                <td>
                  <span class="fw-semibold">{{ r.brand }}</span> <span class="text-primary fw-semibold">{{ r.size }}</span>
                  <span v-if="r.lowStock" class="badge text-bg-danger ms-1">Low stock</span>
                </td>
                <td class="text-center fw-bold" :class="r.lowStock ? 'text-danger' : 'text-success'">{{ r.fullQty }}<span v-if="isAcc(r)" class="fw-normal text-muted small"> pcs</span></td>
                <td class="text-center">{{ isAcc(r) ? "—" : r.emptyQty }}</td>
                <td class="text-center">{{ isAcc(r) ? "—" : r.customerHeldQty }}</td>
                <td class="text-center fw-semibold">{{ isAcc(r) ? "—" : r.total }}</td>
                <template v-if="value">
                  <td class="text-end">{{ money(r.acqCost) }}</td>
                  <td class="text-end">{{ money(r.salesValue) }}</td>
                  <td class="text-end text-nowrap">
                    <div class="fw-semibold">{{ money(r.acqTotal) }}</div>
                    <div class="text-success" style="font-size: 0.75rem;">{{ money(r.salesTotal) }}</div>
                  </td>
                </template>
                <td v-if="auth.isAdmin" class="text-end">
                  <button class="btn btn-sm btn-outline-warning" title="Adjust" @click="openAdjust(r)"><i class="bi bi-sliders"></i></button>
                </td>
              </tr>
              </template>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Movements -->
    <div class="card border-0 shadow-sm">
      <div class="card-body p-0">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 py-2 border-bottom">
          <h6 class="fw-bold mb-0 small"><i class="bi bi-list-check me-1"></i>Mga Galaw (audit)</h6>
          <select v-model="moveFilter" class="form-select form-select-sm" style="max-width: 220px;" @change="loadMoves">
            <option value="">Lahat ng product</option>
            <option v-for="r in rows" :key="r.product" :value="r.product">{{ r.brand }} {{ r.size }}</option>
          </select>
        </div>
        <div v-if="movesLoading" class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm"></span></div>
        <div v-else-if="!moves.length" class="text-center text-muted py-4 small">Wala pang galaw.</div>
        <div v-else class="table-responsive">
          <table class="table table-sm align-middle mb-0 small">
            <thead class="table-light">
              <tr><th>Kailan</th><th>Product</th><th>Uri</th><th class="text-center">Full</th><th class="text-center">Empty</th><th>Ref / Note</th><th>Sino</th></tr>
            </thead>
            <tbody>
              <tr v-for="m in moves" :key="m._id">
                <td class="text-nowrap">{{ fmtDate(m.at) }}</td>
                <td class="text-nowrap">{{ m.brand }} {{ m.size }}</td>
                <td><span class="badge" :class="MOVE_LABEL[m.type]?.cls || 'text-bg-light'">{{ MOVE_LABEL[m.type]?.label || m.type }}</span></td>
                <td class="text-center text-nowrap">
                  <span v-if="m.fullDelta" :class="m.fullDelta > 0 ? 'text-success' : 'text-danger'">{{ signed(m.fullDelta) }}</span>
                  <span class="text-muted"> = {{ m.fullAfter }}</span>
                </td>
                <td class="text-center text-nowrap">
                  <span v-if="m.emptyDelta" :class="m.emptyDelta > 0 ? 'text-success' : 'text-danger'">{{ signed(m.emptyDelta) }}</span>
                  <span class="text-muted"> = {{ m.emptyAfter }}</span>
                </td>
                <td class="text-muted">{{ [m.refNo, m.note].filter(Boolean).join(" · ") }}</td>
                <td>{{ m.username }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ===== Receive ===== -->
    <AppModal v-if="recvOpen" title="Tanggap ng Stock" icon="bi-truck" size="modal-lg" @close="recvOpen = false">
      <div v-if="recvErr" class="alert alert-danger py-2 small">{{ recvErr }}</div>
      <div class="btn-group btn-group-sm w-100 mb-3" role="group">
        <input id="tRefiller" v-model="recv.type" type="radio" class="btn-check" value="REFILLER_EXCHANGE" />
        <label class="btn btn-outline-primary" for="tRefiller">
          <i class="bi bi-arrow-left-right me-1"></i>Refiller exchange <span class="d-none d-sm-inline">(empty → full)</span>
        </label>
        <input id="tNew" v-model="recv.type" type="radio" class="btn-check" value="NEW_CYLINDERS" />
        <label class="btn btn-outline-success" for="tNew"><i class="bi bi-plus-circle me-1"></i>Bagong tangke / accessories</label>
      </div>
      <p class="small text-muted mb-2">
        <template v-if="recv.type === 'REFILLER_EXCHANGE'">Ibinigay ang empties sa refiller, tinanggap ang full: <strong>FULL +N, EMPTY −N</strong>.</template>
        <template v-else>Bagong cylinders (hal. pamalit sa naibenta sa New Set) o bagong stock ng accessories: <strong>FULL/stock +N</strong> lang.</template>
      </p>

      <div v-for="(it, i) in recv.items" :key="i" class="d-flex gap-2 mb-2">
        <select v-model="it.productId" class="form-select form-select-sm">
          <option value="" disabled>Piliin ang product…</option>
          <option v-for="r in rows" :key="r.product" :value="r.product"
            :disabled="recv.items.some((x, j) => j !== i && x.productId === r.product) || (isAcc(r) && recv.type === 'REFILLER_EXCHANGE')">
            {{ r.brand }} {{ r.size }} {{ isAcc(r) ? `(Stock ${r.fullQty})` : `(Full ${r.fullQty} · Empty ${r.emptyQty})` }}
          </option>
        </select>
        <input v-model.number="it.qty" type="number" min="1" step="1" class="form-control form-control-sm" style="max-width: 90px;" aria-label="Dami" />
        <button class="btn btn-sm btn-outline-danger" :disabled="recv.items.length === 1" aria-label="Tanggalin" @click="recv.items.splice(i, 1)">
          <i class="bi bi-trash"></i>
        </button>
      </div>
      <button class="btn btn-sm btn-link px-0 mb-3" @click="recv.items.push({ productId: '', qty: 1 })">
        <i class="bi bi-plus-lg me-1"></i>Isa pang product
      </button>

      <div class="row g-2">
        <div class="col-sm-5">
          <label class="form-label small fw-semibold">Ref No. (DR / resibo)</label>
          <input v-model="recv.refNo" type="text" maxlength="60" class="form-control form-control-sm" />
        </div>
        <div class="col-sm-7">
          <label class="form-label small fw-semibold">Note</label>
          <input v-model="recv.note" type="text" maxlength="200" class="form-control form-control-sm" />
        </div>
      </div>

      <div v-if="recvPreview.length" class="mt-3 small">
        <div class="fw-semibold mb-1">Preview</div>
        <div v-for="p in recvPreview" :key="p.label" :class="{ 'text-danger': p.short }">
          <template v-if="p.acc">{{ p.label }}: Stock {{ p.full }}</template>
          <template v-else>{{ p.label }}: Full {{ p.full }} · Empty {{ p.empty }}</template>
          <span v-if="p.short"> — kulang ang empties</span>
        </div>
      </div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="recvOpen = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="recvBusy || recvPreview.some((p) => p.short)" @click="submitReceive">
          <span v-if="recvBusy" class="spinner-border spinner-border-sm me-1"></span>Save
        </button>
      </template>
    </AppModal>

    <!-- ===== Adjust ===== -->
    <AppModal v-if="adjOpen" title="Inventory Adjustment" icon="bi-sliders" @close="adjOpen = false">
      <div v-if="adjErr" class="alert alert-danger py-2 small">{{ adjErr }}</div>
      <label class="form-label small fw-semibold">Product</label>
      <select v-model="adj.productId" class="form-select form-select-sm mb-3">
        <option value="" disabled>Piliin…</option>
        <option v-for="r in rows" :key="r.product" :value="r.product">{{ r.brand }} {{ r.size }}</option>
      </select>
      <div class="row g-2 mb-2">
        <div class="col-6">
          <label class="form-label small fw-semibold">{{ isAcc(adjRow) ? "STOCK" : "FULL" }} (+ / −)</label>
          <input v-model.number="adj.fullDelta" type="number" step="1" class="form-control form-control-sm" />
          <div v-if="adjRow" class="form-text">{{ adjRow.fullQty }} → {{ adjRow.fullQty + (Number(adj.fullDelta) || 0) }}</div>
        </div>
        <div v-if="!isAcc(adjRow)" class="col-6">
          <label class="form-label small fw-semibold">EMPTY (+ / −)</label>
          <input v-model.number="adj.emptyDelta" type="number" step="1" class="form-control form-control-sm" />
          <div v-if="adjRow" class="form-text">{{ adjRow.emptyQty }} → {{ adjRow.emptyQty + (Number(adj.emptyDelta) || 0) }}</div>
        </div>
      </div>
      <label class="form-label small fw-semibold">Dahilan *</label>
      <input v-model="adj.reason" type="text" maxlength="200" list="adjReasons" class="form-control form-control-sm" />
      <datalist id="adjReasons"><option v-for="r in ADJ_REASONS" :key="r" :value="r" /></datalist>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="adjOpen = false">Cancel</button>
        <button class="btn btn-warning btn-sm fw-semibold" :disabled="adjBusy || !adj.productId || adj.reason.trim().length < 3" @click="submitAdjust">
          <span v-if="adjBusy" class="spinner-border spinner-border-sm me-1"></span>Save
        </button>
      </template>
    </AppModal>
  </div>
</template>
