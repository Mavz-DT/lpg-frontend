<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import AppModal from "../../components/AppModal.vue";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";

const products = ref([]);
const settings = ref(null);
const loading = ref(true);
const error = ref("");
const flash = ref("");
const showInactive = ref(false);

const visible = computed(() => products.value.filter((p) => showInactive.value || p.active));

const fmtDate = (d) =>
  new Date(d).toLocaleString("en-PH", {
    month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila",
  });
const fmtDay = (d) =>
  new Date(d).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Manila" });

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const [p, s] = await Promise.all([api.get("/products", { params: { includeInactive: 1 } }), api.get("/settings")]);
    products.value = p.data;
    settings.value = s.data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}

function notify(msg) {
  flash.value = msg;
  setTimeout(() => { if (flash.value === msg) flash.value = ""; }, 4000);
}

// ===================== Add product =====================
const addOpen = ref(false);
const addErr = ref("");
const addBusy = ref(false);
const addForm = reactive({ brand: "", size: "", refillPrice: null, newSetPrice: null, depositAmount: null, refillCost: "", newSetCost: "", lowStockThreshold: 0 });

function openAdd() {
  Object.assign(addForm, { brand: "", size: "", refillPrice: null, newSetPrice: null, depositAmount: null, refillCost: "", newSetCost: "", lowStockThreshold: 0 });
  addErr.value = "";
  addOpen.value = true;
}
function onSizePick() {
  const d = settings.value?.defaultDeposits?.[addForm.size];
  if (d !== undefined && (addForm.depositAmount === null || addForm.depositAmount === "")) addForm.depositAmount = d;
}
async function submitAdd() {
  addErr.value = "";
  addBusy.value = true;
  try {
    await api.post("/products", { ...addForm });
    addOpen.value = false;
    notify(`Naidagdag ang ${addForm.brand} ${addForm.size}.`);
    await load();
  } catch (e) {
    addErr.value = errMsg(e, "Hindi maidagdag.");
  } finally {
    addBusy.value = false;
  }
}

// ===================== Edit (active / threshold) =====================
const editOpen = ref(false);
const editErr = ref("");
const editForm = reactive({ _id: "", label: "", active: true, lowStockThreshold: 0 });
function openEdit(p) {
  Object.assign(editForm, { _id: p._id, label: `${p.brand} ${p.size}`, active: p.active, lowStockThreshold: p.lowStockThreshold });
  editErr.value = "";
  editOpen.value = true;
}
async function submitEdit() {
  editErr.value = "";
  try {
    await api.patch(`/products/${editForm._id}`, { active: editForm.active, lowStockThreshold: editForm.lowStockThreshold });
    editOpen.value = false;
    await load();
  } catch (e) {
    editErr.value = errMsg(e, "Hindi ma-save.");
  }
}

// ===================== Monthly price update =====================
const updOpen = ref(false);
const updErr = ref("");
const updBusy = ref(false);
const updForm = reactive({ effectiveDate: "", note: "", rows: [] });
const today = businessDay();

function openUpdate() {
  const monthName = new Date().toLocaleDateString("en-PH", { month: "long", year: "numeric", timeZone: "Asia/Manila" });
  updForm.effectiveDate = today;
  updForm.note = `${monthName} price adjustment`;
  updForm.rows = products.value.filter((p) => p.active).map((p) => ({
    productId: p._id, label: `${p.brand} ${p.size}`,
    cur: { refillPrice: p.refillPrice, newSetPrice: p.newSetPrice, depositAmount: p.depositAmount, refillCost: p.refillCost ?? null, newSetCost: p.newSetCost ?? null },
    refillPrice: p.refillPrice, newSetPrice: p.newSetPrice, depositAmount: p.depositAmount,
    refillCost: p.refillCost ?? "", newSetCost: p.newSetCost ?? "",
  }));
  updErr.value = "";
  updOpen.value = true;
}
const UPD_FIELDS = ["refillPrice", "newSetPrice", "depositAmount", "refillCost", "newSetCost"];
const COST = ["refillCost", "newSetCost"];
const norm = (f, v) => (COST.includes(f) ? (v === "" || v === null ? null : Number(v)) : Number(v));
const isChanged = (r) => UPD_FIELDS.some((f) => norm(f, r[f]) !== norm(f, r.cur[f]));
const changedRows = computed(() => updForm.rows.filter(isChanged));

// Mabilis na +/− sa lahat ng refill (hal. +₱0.85/kg × 11kg)
const bulkDelta = ref(null);
function applyBulk() {
  const d = Number(bulkDelta.value);
  if (!Number.isFinite(d) || !d) return;
  for (const r of updForm.rows) {
    r.refillPrice = Math.round((Number(r.refillPrice) + d) * 100) / 100;
    if (Number(r.newSetPrice) > 0) r.newSetPrice = Math.round((Number(r.newSetPrice) + d) * 100) / 100;
  }
}

async function submitUpdate() {
  updErr.value = "";
  if (!changedRows.value.length) { updErr.value = "Walang binagong presyo."; return; }
  updBusy.value = true;
  try {
    const { data } = await api.post("/pricing/update", {
      effectiveDate: updForm.effectiveDate === today ? "" : updForm.effectiveDate,
      note: updForm.note,
      items: changedRows.value.map((r) => ({ productId: r.productId, refillPrice: r.refillPrice, newSetPrice: r.newSetPrice, depositAmount: r.depositAmount, refillCost: norm("refillCost", r.refillCost), newSetCost: norm("newSetCost", r.newSetCost) })),
    });
    updOpen.value = false;
    notify(data.scheduled
      ? `Naka-schedule ang ${data.updated} presyo simula ${fmtDate(data.effectiveFrom)}.`
      : `Na-update ang ${data.updated} presyo (effective na ngayon).`);
    await load();
  } catch (e) {
    updErr.value = errMsg(e, "Hindi ma-save.");
  } finally {
    updBusy.value = false;
  }
}

// ===================== History / scheduled =====================
const histOpen = ref(false);
const histLabel = ref("");
const histRows = ref([]);
async function openHistory(p) {
  histLabel.value = `${p.brand} ${p.size}`;
  histRows.value = [];
  histOpen.value = true;
  try {
    histRows.value = (await api.get(`/pricing/history/${p._id}`)).data;
  } catch (e) {
    histOpen.value = false;
    error.value = errMsg(e);
  }
}
async function cancelScheduled(s, p) {
  if (!confirm(`Kanselahin ang naka-schedule na presyo ng ${p.brand} ${p.size} sa ${fmtDay(s.effectiveFrom)}?`)) return;
  try {
    await api.delete(`/pricing/scheduled/${s._id}`);
    notify("Nakansela ang naka-schedule na presyo.");
    await load();
  } catch (e) {
    error.value = errMsg(e);
  }
}

const noSetup = computed(() => settings.value && !settings.value.enabledBrands?.length);

onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-tags me-2 text-primary"></i>Products &amp; Pricing</h5>
        <small class="text-muted">Brand × size, presyo, at buwanang price update (may history)</small>
      </div>
      <div class="d-flex gap-2">
        <button class="btn btn-outline-primary btn-sm fw-semibold" :disabled="loading || noSetup" @click="openAdd">
          <i class="bi bi-plus-lg me-1"></i>Add Product
        </button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="loading || !products.some((p) => p.active)" @click="openUpdate">
          <i class="bi bi-calendar2-week me-1"></i>Price Update
        </button>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>
    <div v-if="noSetup" class="alert alert-info py-2 small">
      <i class="bi bi-info-circle me-1"></i>Magdagdag muna ng brands sa
      <router-link to="/settings" class="fw-semibold">Settings</router-link> bago gumawa ng product.
    </div>

    <div class="card border-0 shadow-sm">
      <div class="card-body p-0">
        <div class="d-flex align-items-center justify-content-between px-3 py-2 border-bottom">
          <small class="text-muted">{{ visible.length }} product(s)</small>
          <div class="form-check form-switch small mb-0">
            <input id="showInactive" v-model="showInactive" class="form-check-input" type="checkbox" />
            <label class="form-check-label" for="showInactive">Ipakita ang inactive</label>
          </div>
        </div>

        <div v-if="loading" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
        <div v-else-if="!visible.length" class="text-center text-muted py-5 small">Wala pang product.</div>
        <div v-else class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr>
                <th>Product</th>
                <th class="text-end">Refill / Swap</th>
                <th class="text-end">New Set</th>
                <th class="text-end">Deposit</th>
                <th class="text-end">Puhunan</th>
                <th class="text-center">Low-stock</th>
                <th>Naka-schedule</th>
                <th class="text-end"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in visible" :key="p._id" :class="{ 'opacity-50': !p.active }">
                <td>
                  <div class="fw-semibold">{{ p.brand }} <span class="text-primary">{{ p.size }}</span></div>
                  <div class="text-muted" style="font-size: 0.7rem;">
                    <span v-if="!p.active" class="badge text-bg-secondary me-1">Inactive</span>
                    <span v-if="p.priceSince">Mula {{ fmtDate(p.priceSince) }}</span>
                  </div>
                </td>
                <td class="text-end fw-semibold">{{ formatPeso(p.refillPrice) }}</td>
                <td class="text-end">{{ p.newSetPrice > 0 ? formatPeso(p.newSetPrice) : "—" }}</td>
                <td class="text-end">{{ p.depositAmount > 0 ? formatPeso(p.depositAmount) : "—" }}</td>
                <td class="text-end text-muted">{{ p.refillCost == null ? "—" : formatPeso(p.refillCost) }}</td>
                <td class="text-center">{{ p.lowStockThreshold > 0 ? `≤ ${p.lowStockThreshold}` : "—" }}</td>
                <td>
                  <div v-for="s in p.scheduled" :key="s._id" class="d-flex align-items-center gap-1 mb-1">
                    <span class="badge text-bg-warning-subtle border border-warning-subtle text-warning-emphasis">
                      {{ fmtDay(s.effectiveFrom) }}: {{ formatPeso(s.refillPrice) }}
                    </span>
                    <button class="btn btn-link btn-sm p-0 text-danger" title="Kanselahin" @click="cancelScheduled(s, p)">
                      <i class="bi bi-x-circle"></i>
                    </button>
                  </div>
                  <span v-if="!p.scheduled?.length" class="text-muted">—</span>
                </td>
                <td class="text-end text-nowrap">
                  <button class="btn btn-sm btn-outline-secondary me-1" title="Price history" @click="openHistory(p)">
                    <i class="bi bi-clock-history"></i>
                  </button>
                  <button class="btn btn-sm btn-outline-primary" title="Edit" @click="openEdit(p)">
                    <i class="bi bi-pencil"></i>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ===== Add Product ===== -->
    <AppModal v-if="addOpen" title="Bagong Product" icon="bi-plus-circle" @close="addOpen = false">
      <div v-if="addErr" class="alert alert-danger py-2 small">{{ addErr }}</div>
      <div class="row g-2">
        <div class="col-7">
          <label class="form-label small fw-semibold">Brand *</label>
          <select v-model="addForm.brand" class="form-select form-select-sm">
            <option value="" disabled>Piliin…</option>
            <option v-for="b in settings?.enabledBrands" :key="b" :value="b">{{ b }}</option>
          </select>
        </div>
        <div class="col-5">
          <label class="form-label small fw-semibold">Size *</label>
          <select v-model="addForm.size" class="form-select form-select-sm" @change="onSizePick">
            <option value="" disabled>Piliin…</option>
            <option v-for="s in settings?.enabledSizes" :key="s" :value="s">{{ s }}</option>
          </select>
        </div>
        <div class="col-12 col-sm-4">
          <label class="form-label small fw-semibold">Refill / Swap *</label>
          <div class="input-group input-group-sm"><span class="input-group-text">₱</span>
            <input v-model.number="addForm.refillPrice" type="number" min="0" step="0.01" class="form-control" /></div>
        </div>
        <div class="col-6 col-sm-4">
          <label class="form-label small fw-semibold">New Set (all-in)</label>
          <div class="input-group input-group-sm"><span class="input-group-text">₱</span>
            <input v-model.number="addForm.newSetPrice" type="number" min="0" step="0.01" class="form-control" placeholder="0 = wala" /></div>
        </div>
        <div class="col-6 col-sm-4">
          <label class="form-label small fw-semibold">Deposit (Borrow)</label>
          <div class="input-group input-group-sm"><span class="input-group-text">₱</span>
            <input v-model.number="addForm.depositAmount" type="number" min="0" step="0.01" class="form-control" placeholder="0 = wala" /></div>
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold">Puhunan kada refill</label>
          <div class="input-group input-group-sm"><span class="input-group-text">₱</span>
            <input v-model="addForm.refillCost" type="number" min="0" step="0.01" class="form-control" placeholder="blangko = hindi alam" /></div>
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold">Puhunan kada new set</label>
          <div class="input-group input-group-sm"><span class="input-group-text">₱</span>
            <input v-model="addForm.newSetCost" type="number" min="0" step="0.01" class="form-control" placeholder="blangko = hindi alam" /></div>
          <div class="form-text">Admin lang ang nakakakita. Para sa tubo sa Reports.</div>
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold">Low-stock alert (FULL ≤)</label>
          <input v-model.number="addForm.lowStockThreshold" type="number" min="0" step="1" class="form-control form-control-sm" />
          <div class="form-text">0 = walang alert</div>
        </div>
      </div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="addOpen = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="addBusy || !addForm.brand || !addForm.size || !addForm.refillPrice" @click="submitAdd">
          <span v-if="addBusy" class="spinner-border spinner-border-sm me-1"></span>Save
        </button>
      </template>
    </AppModal>

    <!-- ===== Edit ===== -->
    <AppModal v-if="editOpen" :title="editForm.label" icon="bi-pencil" @close="editOpen = false">
      <div v-if="editErr" class="alert alert-danger py-2 small">{{ editErr }}</div>
      <div class="form-check form-switch mb-3">
        <input id="edActive" v-model="editForm.active" class="form-check-input" type="checkbox" />
        <label class="form-check-label small" for="edActive">Active (lumalabas sa POS at Inventory)</label>
      </div>
      <label class="form-label small fw-semibold">Low-stock alert (FULL ≤)</label>
      <input v-model.number="editForm.lowStockThreshold" type="number" min="0" step="1" class="form-control form-control-sm" style="max-width: 160px;" />
      <div class="form-text">Ang presyo ay binabago sa <strong>Price Update</strong> para may history.</div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="editOpen = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" @click="submitEdit">Save</button>
      </template>
    </AppModal>

    <!-- ===== Price Update ===== -->
    <AppModal v-if="updOpen" title="Price Update" icon="bi-calendar2-week" size="modal-xl" @close="updOpen = false">
      <div v-if="updErr" class="alert alert-danger py-2 small">{{ updErr }}</div>
      <div class="row g-2 mb-3">
        <div class="col-6 col-md-3">
          <label class="form-label small fw-semibold">Effective</label>
          <input v-model="updForm.effectiveDate" type="date" :min="today" class="form-control form-control-sm" />
          <div class="form-text">
            {{ updForm.effectiveDate === today ? "Ngayon na (agad)" : "Simula 3:00 AM ng araw na iyon" }}
          </div>
        </div>
        <div class="col-6 col-md-5">
          <label class="form-label small fw-semibold">Note</label>
          <input v-model="updForm.note" type="text" maxlength="200" class="form-control form-control-sm" />
        </div>
        <div class="col-12 col-md-4">
          <label class="form-label small fw-semibold">Dagdag/bawas sa lahat (₱)</label>
          <div class="input-group input-group-sm">
            <input v-model.number="bulkDelta" type="number" step="0.01" class="form-control" placeholder="hal. 9.35 o -12.10" />
            <button class="btn btn-outline-secondary" type="button" @click="applyBulk">Apply</button>
          </div>
          <div class="form-text">Sa Refill/Swap at New Set (hindi sa deposit)</div>
        </div>
      </div>

      <div class="table-responsive">
        <table class="table table-sm align-middle small mb-0">
          <thead class="table-light">
            <tr>
              <th>Product</th>
              <th style="min-width: 130px;">Refill / Swap</th>
              <th style="min-width: 130px;">New Set</th>
              <th style="min-width: 130px;">Deposit</th>
              <th style="min-width: 120px;">Puhunan refill</th>
              <th style="min-width: 120px;">Puhunan set</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in updForm.rows" :key="r.productId" :class="{ 'table-warning': isChanged(r) }">
              <td class="fw-semibold">{{ r.label }}</td>
              <td v-for="f in UPD_FIELDS" :key="f">
                <input v-model="r[f]" type="number" min="0" step="0.01" class="form-control form-control-sm" :placeholder="COST.includes(f) ? 'hindi alam' : ''" />
                <div class="text-muted" style="font-size: 0.7rem;">dati: {{ r.cur[f] === null ? '—' : formatPeso(r.cur[f]) }}</div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <template #footer>
        <small class="text-muted me-auto">{{ changedRows.length }} binago</small>
        <button class="btn btn-light btn-sm" @click="updOpen = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="updBusy || !changedRows.length" @click="submitUpdate">
          <span v-if="updBusy" class="spinner-border spinner-border-sm me-1"></span>Save Prices
        </button>
      </template>
    </AppModal>

    <!-- ===== History ===== -->
    <AppModal v-if="histOpen" :title="`Price History · ${histLabel}`" icon="bi-clock-history" size="modal-lg" @close="histOpen = false">
      <div v-if="!histRows.length" class="text-center text-muted py-4"><span class="spinner-border spinner-border-sm"></span></div>
      <div v-else class="table-responsive">
        <table class="table table-sm small align-middle mb-0">
          <thead class="table-light">
            <tr><th>Simula</th><th>Hanggang</th><th class="text-end">Refill/Swap</th><th class="text-end">New Set</th><th class="text-end">Deposit</th><th class="text-end">Puhunan</th><th>Note</th></tr>
          </thead>
          <tbody>
            <tr v-for="h in histRows" :key="h._id">
              <td class="text-nowrap">{{ fmtDate(h.effectiveFrom) }}</td>
              <td class="text-nowrap">{{ h.effectiveTo ? fmtDate(h.effectiveTo) : "—" }}</td>
              <td class="text-end fw-semibold">{{ formatPeso(h.refillPrice) }}</td>
              <td class="text-end">{{ formatPeso(h.newSetPrice) }}</td>
              <td class="text-end">{{ formatPeso(h.depositAmount) }}</td>
              <td class="text-end text-muted">{{ h.refillCost == null ? "—" : formatPeso(h.refillCost) }}</td>
              <td class="text-muted">{{ h.note }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </AppModal>
  </div>
</template>
