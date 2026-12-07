<script setup>
import { ref, reactive, computed, onMounted, nextTick } from "vue";
import { useRoute, useRouter } from "vue-router";
import ScanModal from "../../components/ScanModal.vue";
import { findByScan, parseScan, qrDataUrl, qrPayload, printLabels } from "../../utils/productQr.js";
import { useScanWedge } from "../../composables/useScanWedge.js";
import api, { errMsg } from "../../services/api.js";
import AppModal from "../../components/AppModal.vue";
import SearchBox from "../../components/SearchBox.vue";
import { matches } from "../../utils/search.js";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";

const products = ref([]);
const settings = ref(null);
const loading = ref(true);
const error = ref("");
const flash = ref("");
const showInactive = ref(false);

const q = ref("");
const visible = computed(() => products.value.filter((p) => (showInactive.value || p.active) && matches(q.value, p.brand, p.size, p.code, p.barcode, isAcc(p) ? "accessory" : "")));
const isAcc = (p) => p?.kind === "ACCESSORY";
const firstAcc = computed(() => visible.value.find(isAcc)?._id);
// Mga default na produkto (₱0, inactive) na hindi pa nalalagyan ng presyo
const unpriced = computed(() => products.value.filter((p) => !p.active && !(p.refillPrice > 0)).length);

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
const addForm = reactive({ kind: "CYLINDER", brand: "", size: "", refillPrice: null, newSetPrice: null, depositAmount: null, refillCost: "", newSetCost: "", lowStockThreshold: 0 });

function openAdd(kind = "CYLINDER") {
  Object.assign(addForm, { kind, brand: "", size: kind === "ACCESSORY" ? "Standard" : "", refillPrice: null, newSetPrice: null, depositAmount: null, refillCost: "", newSetCost: "", lowStockThreshold: 0 });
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
    const body = isAcc(addForm)
      ? { kind: "ACCESSORY", brand: addForm.brand, size: addForm.size, refillPrice: addForm.refillPrice, refillCost: addForm.refillCost, lowStockThreshold: addForm.lowStockThreshold }
      : { ...addForm };
    await api.post("/products", body);
    addOpen.value = false;
    notify(`Naidagdag ang ${addForm.brand} ${addForm.size}.`);
    await load();
  } catch (e) {
    addErr.value = errMsg(e, "Hindi maidagdag.");
  } finally {
    addBusy.value = false;
  }
}

// ===================== Edit (pangalan / active / threshold) =====================
const editOpen = ref(false);
const editErr = ref("");
const editForm = reactive({ _id: "", label: "", brand: "", size: "", origBrand: "", origSize: "", active: true, lowStockThreshold: 0, kind: "CYLINDER", priced: true });
function openEdit(p) {
  Object.assign(editForm, {
    _id: p._id, label: `${p.brand} ${p.size}`, brand: p.brand, size: p.size, origBrand: p.brand, origSize: p.size,
    active: p.active, lowStockThreshold: p.lowStockThreshold, kind: p.kind, priced: p.refillPrice > 0,
  });
  editErr.value = "";
  editOpen.value = true;
}
// Tangke: brand/size mula sa Settings (kasama ang kasalukuyan kahit natanggal na sa Settings)
const withCur = (list, cur) => (list || []).some((x) => x.toLowerCase() === String(cur).toLowerCase()) ? list : [cur, ...(list || [])];
const editBrands = computed(() => withCur(settings.value?.enabledBrands, editForm.origBrand));
const editSizes = computed(() => withCur(settings.value?.enabledSizes, editForm.origSize));
const nameChanged = computed(() => editForm.brand.trim() !== editForm.origBrand || editForm.size.trim() !== editForm.origSize);
async function submitEdit() {
  editErr.value = "";
  if (editForm.kind === "ACCESSORY" && editForm.brand.trim().length < 2) { editErr.value = "Ilagay ang pangalan ng item."; return; }
  try {
    await api.patch(`/products/${editForm._id}`, {
      active: editForm.active, lowStockThreshold: editForm.lowStockThreshold,
      ...(nameChanged.value ? { brand: editForm.brand.trim(), size: editForm.size.trim() } : {}),
    });
    editOpen.value = false;
    await load();
  } catch (e) {
    editErr.value = errMsg(e, "Hindi ma-save.");
  }
}
// Delete: para lang sa hindi pa nagamit (backend ang nagbabantay — 409 kapag may benta/galaw)
const delBusy = ref(false);
async function deleteProduct() {
  if (!confirm(`Burahin ang ${editForm.label}? Hindi na ito maibabalik.`)) return;
  editErr.value = "";
  delBusy.value = true;
  try {
    await api.delete(`/products/${editForm._id}`);
    editOpen.value = false;
    notify(`Nabura ang ${editForm.label}.`);
    await load();
  } catch (e) {
    editErr.value = errMsg(e, "Hindi mabura.");
  } finally {
    delBusy.value = false;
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
  // Kasama ang inactive: para malagyan ng presyo ang mga default (₱0) bago i-activate
  updForm.rows = products.value.map((p) => ({
    productId: p._id, label: `${p.brand} ${p.size}`, acc: isAcc(p), active: p.active,
    cur: { refillPrice: p.refillPrice, newSetPrice: p.newSetPrice, depositAmount: p.depositAmount, refillCost: p.refillCost ?? null, newSetCost: p.newSetCost ?? null },
    refillPrice: p.refillPrice, newSetPrice: p.newSetPrice, depositAmount: p.depositAmount,
    refillCost: p.refillCost ?? "", newSetCost: p.newSetCost ?? "",
  }));
  updErr.value = "";
  updOpen.value = true;
}
const UPD_FIELDS = ["refillPrice", "newSetPrice", "depositAmount", "refillCost", "newSetCost"];
const COST = ["refillCost", "newSetCost"];
const ACC_NA = ["newSetPrice", "depositAmount", "newSetCost"]; // walang ganito ang accessories
const norm = (f, v) => (COST.includes(f) ? (v === "" || v === null ? null : Number(v)) : Number(v));
const isChanged = (r) => UPD_FIELDS.some((f) => norm(f, r[f]) !== norm(f, r.cur[f]));
const changedRows = computed(() => updForm.rows.filter(isChanged));

// Mabilis na +/− sa lahat ng refill (hal. +₱0.85/kg × 11kg)
const bulkDelta = ref(null);
function applyBulk() {
  const d = Number(bulkDelta.value);
  if (!Number.isFinite(d) || !d) return;
  for (const r of updForm.rows) {
    if (r.acc || !(Number(r.refillPrice) > 0)) continue; // tangke na may presyo lang (hindi accessories o ₱0 na default)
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

// ===================== QR code / barcode =====================
const route = useRoute();
const router = useRouter();
const qrOn = computed(() => !!settings.value?.enableProductQr);
const highlightId = ref("");

// QR ng isang produkto: larawan + barcode (factory) + print
const qrOpen = ref(false);
const qrProd = ref(null);
const qrImg = ref("");
const qrErr = ref("");
const qrBusy = ref(false);
const qrForm = reactive({ barcode: "", copies: 1, withPrice: true });
async function openQr(p) {
  qrProd.value = p;
  qrImg.value = "";
  qrErr.value = "";
  Object.assign(qrForm, { barcode: p.barcode || "", copies: 1, withPrice: true });
  qrOpen.value = true;
  try { qrImg.value = await qrDataUrl(qrPayload(p), 360); } catch (e) { qrErr.value = "Hindi magawa ang QR."; }
}
async function saveBarcode() {
  qrErr.value = "";
  qrBusy.value = true;
  try {
    const { data } = await api.patch(`/products/${qrProd.value._id}`, { barcode: qrForm.barcode.trim() });
    const p = products.value.find((x) => x._id === data._id);
    if (p) p.barcode = data.barcode;
    qrProd.value = { ...qrProd.value, barcode: data.barcode };
    notify(data.barcode ? `Na-save ang barcode ng ${data.brand} ${data.size}.` : `Tinanggal ang barcode ng ${data.brand} ${data.size}.`);
  } catch (e) {
    qrErr.value = errMsg(e, "Hindi ma-save ang barcode.");
  } finally {
    qrBusy.value = false;
  }
}
function downloadQr() {
  const a = document.createElement("a");
  a.href = qrImg.value;
  a.download = `${qrProd.value.code}.png`;
  a.click();
}
async function printOne() {
  qrBusy.value = true;
  try { await printLabels([qrProd.value], { withPrice: qrForm.withPrice, copies: Number(qrForm.copies) || 1, fileName: `qr-${qrProd.value.code}.pdf` }); }
  catch { qrErr.value = "Hindi magawa ang PDF."; }
  finally { qrBusy.value = false; }
}

// Print Labels (marami): accessories ang naka-check by default
const lblOpen = ref(false);
const lblBusy = ref(false);
const lblErr = ref("");
const lblForm = reactive({ ids: [], copies: 1, withPrice: true });
const labelable = computed(() => products.value.filter((p) => p.active && p.code));
function openLabels() {
  lblForm.ids = labelable.value.filter(isAcc).map((p) => p._id);
  lblForm.copies = 1;
  lblForm.withPrice = true;
  lblErr.value = "";
  lblOpen.value = true;
}
const lblCount = computed(() => lblForm.ids.length * Math.max(1, Number(lblForm.copies) || 1));
async function submitLabels() {
  lblErr.value = "";
  lblBusy.value = true;
  try {
    const list = labelable.value.filter((p) => lblForm.ids.includes(p._id));
    await printLabels(list, { withPrice: lblForm.withPrice, copies: Math.max(1, Number(lblForm.copies) || 1) });
    lblOpen.value = false;
  } catch {
    lblErr.value = "Hindi magawa ang PDF.";
  } finally {
    lblBusy.value = false;
  }
}

// Scan → hanapin at buksan ang produkto
const scanOpen = ref(false);
const scanStatus = ref(null);
async function goToScanned(text) {
  if (!qrOn.value) return;
  const p = findByScan(products.value, text);
  if (!p) {
    scanStatus.value = { ok: false, text: `Hindi kilala ang code: ${parseScan(text)}` };
    if (!scanOpen.value) error.value = scanStatus.value.text;
    return;
  }
  error.value = "";
  scanOpen.value = false;
  if (!p.active) showInactive.value = true;
  if (!visible.value.includes(p)) q.value = "";
  highlightId.value = p._id;
  await nextTick();
  document.getElementById(`prod-${p._id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  openQr(p);
  setTimeout(() => { if (highlightId.value === p._id) highlightId.value = ""; }, 4000);
}
useScanWedge(goToScanned, { enabled: () => qrOn.value && !qrOpen.value && !lblOpen.value });

onMounted(async () => {
  await load();
  const code = route.query.scan;
  if (code) {
    router.replace({ query: { ...route.query, scan: undefined } });
    goToScanned(String(code));
  }
});
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-tags me-2 text-primary"></i>Products &amp; Pricing</h5>
        <small class="text-muted">Brand × size, presyo, at buwanang price update (may history)</small>
      </div>
      <div class="d-flex flex-wrap gap-2">
        <template v-if="qrOn">
          <button class="btn btn-outline-dark btn-sm fw-semibold" :disabled="loading" title="I-scan ang QR o barcode" @click="scanStatus = null; scanOpen = true">
            <i class="bi bi-qr-code-scan me-1"></i>Scan
          </button>
          <button class="btn btn-outline-dark btn-sm fw-semibold" :disabled="loading || !labelable.length" @click="openLabels">
            <i class="bi bi-printer me-1"></i>Print Labels
          </button>
        </template>
        <button class="btn btn-outline-primary btn-sm fw-semibold" :disabled="loading || noSetup" @click="openAdd('CYLINDER')">
          <i class="bi bi-plus-lg me-1"></i>Add Product
        </button>
        <button class="btn btn-outline-secondary btn-sm fw-semibold" :disabled="loading" @click="openAdd('ACCESSORY')">
          <i class="bi bi-tools me-1"></i>Add Accessory
        </button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="loading || !products.length" @click="openUpdate">
          <i class="bi bi-calendar2-week me-1"></i>Price Update
        </button>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>
    <div v-if="unpriced" class="alert alert-warning py-2 small">
      <i class="bi bi-info-circle me-1"></i>May {{ unpriced }} default na produkto na wala pang presyo (naka-off).
      Lagyan ng presyo sa <strong>Price Update</strong>, saka i-<strong>Edit → Active</strong>. Burahin ang hindi ninyo binebenta.
      <button class="btn btn-link btn-sm p-0 align-baseline" @click="showInactive = true">Ipakita</button>
    </div>
    <div v-if="noSetup" class="alert alert-info py-2 small">
      <i class="bi bi-info-circle me-1"></i>Magdagdag muna ng brands sa
      <router-link to="/settings" class="fw-semibold">Settings</router-link> bago gumawa ng product.
    </div>

    <div class="card border-0 shadow-sm">
      <div class="card-body p-0">
        <div class="d-flex flex-wrap align-items-center gap-2 px-3 py-2 border-bottom">
          <SearchBox id="prodSearch" v-model="q" placeholder="Hanapin ang product..." label="Hanapin ang product" />
          <small class="text-muted me-auto">{{ visible.length }} product(s)</small>
          <div class="form-check form-switch small mb-0">
            <input id="showInactive" v-model="showInactive" class="form-check-input" type="checkbox" />
            <label class="form-check-label" for="showInactive">Ipakita ang inactive</label>
          </div>
        </div>

        <div v-if="loading" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
        <div v-else-if="!visible.length" class="text-center text-muted py-5 small">
          <template v-if="q.trim()">Walang product na tugma sa "{{ q }}". <button class="btn btn-link btn-sm p-0 align-baseline" @click="q = ''">I-clear</button></template>
          <template v-else>Wala pang product.</template>
        </div>
        <div v-else class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr>
                <th>Product</th>
                <th class="text-end">Refill / Swap <span class="fw-normal text-muted">· Presyo</span></th>
                <th class="text-end">New Set</th>
                <th class="text-end">Deposit</th>
                <th class="text-end">Puhunan</th>
                <th class="text-center">Low-stock</th>
                <th>Naka-schedule</th>
                <th class="text-end"></th>
              </tr>
            </thead>
            <tbody>
              <template v-for="p in visible" :key="p._id">
              <tr v-if="p._id === firstAcc" class="table-light">
                <td colspan="8" class="fw-semibold small text-muted"><i class="bi bi-tools me-1"></i>Accessories <span class="fw-normal">(presyo kada piraso)</span></td>
              </tr>
              <tr :id="`prod-${p._id}`" :class="{ 'opacity-50': !p.active, 'table-info': highlightId === p._id }">
                <td>
                  <div class="fw-semibold">{{ p.brand }} <span class="text-primary">{{ p.size }}</span></div>
                  <div class="text-muted" style="font-size: 0.7rem;">
                    <span v-if="!p.active" class="badge text-bg-secondary me-1">Inactive</span>
                    <span v-if="!(p.refillPrice > 0)" class="badge text-bg-warning me-1">Walang presyo</span>
                    <span v-if="p.priceSince">Mula {{ fmtDate(p.priceSince) }}</span>
                    <template v-if="qrOn && p.code">
                      <span class="badge text-bg-light border font-monospace ms-1">{{ p.code }}</span>
                      <span v-if="p.barcode" class="ms-1" title="Factory barcode"><i class="bi bi-upc"></i> {{ p.barcode }}</span>
                    </template>
                  </div>
                </td>
                <td class="text-end fw-semibold">{{ formatPeso(p.refillPrice) }}</td>
                <td class="text-end">{{ p.newSetPrice > 0 ? formatPeso(p.newSetPrice) : "—" }}</td>
                <td class="text-end">{{ isAcc(p) || !(p.refillPrice > 0) ? "—" : p.depositAmount > 0 ? formatPeso(p.depositAmount) : "₱0 (pahiram)" }}</td>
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
                  <button v-if="qrOn && p.code" class="btn btn-sm btn-outline-dark me-1" title="QR code / barcode" :aria-label="`QR code ng ${p.brand} ${p.size}`" @click="openQr(p)">
                    <i class="bi bi-qr-code"></i>
                  </button>
                  <button class="btn btn-sm btn-outline-secondary me-1" title="Price history" @click="openHistory(p)">
                    <i class="bi bi-clock-history"></i>
                  </button>
                  <button class="btn btn-sm btn-outline-primary" title="Edit" @click="openEdit(p)">
                    <i class="bi bi-pencil"></i>
                  </button>
                </td>
              </tr>
              </template>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- ===== Add Product ===== -->
    <AppModal v-if="addOpen" :title="isAcc(addForm) ? 'Bagong Accessory' : 'Bagong Product'" :icon="isAcc(addForm) ? 'bi-tools' : 'bi-plus-circle'" @close="addOpen = false">
      <div v-if="addErr" class="alert alert-danger py-2 small">{{ addErr }}</div>
      <div v-if="isAcc(addForm)" class="row g-2">
        <div class="col-7">
          <label class="form-label small fw-semibold" for="accName">Pangalan ng item *</label>
          <input id="accName" v-model="addForm.brand" type="text" maxlength="40" list="accNames" class="form-control form-control-sm" placeholder="hal. Hose, Regulator, Burner" />
          <datalist id="accNames"><option v-for="n in ['Hose', 'Regulator', 'Burner', 'Hose clamp', 'Gas stove']" :key="n" :value="n" /></datalist>
        </div>
        <div class="col-5">
          <label class="form-label small fw-semibold" for="accVar">Uri / variant</label>
          <input id="accVar" v-model="addForm.size" type="text" maxlength="20" class="form-control form-control-sm" placeholder="hal. 1.5m, Single" />
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold" for="accPrice">Presyo kada piraso *</label>
          <div class="input-group input-group-sm"><span class="input-group-text">₱</span>
            <input id="accPrice" v-model.number="addForm.refillPrice" type="number" min="0" step="0.01" class="form-control" /></div>
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold" for="accCost">Puhunan kada piraso</label>
          <div class="input-group input-group-sm"><span class="input-group-text">₱</span>
            <input id="accCost" v-model="addForm.refillCost" type="number" min="0" step="0.01" class="form-control" placeholder="blangko = hindi alam" /></div>
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold" for="accLow">Low-stock alert (≤)</label>
          <input id="accLow" v-model.number="addForm.lowStockThreshold" type="number" min="0" step="1" class="form-control form-control-sm" />
          <div class="form-text">0 = walang alert</div>
        </div>
        <div class="col-12"><div class="form-text">Ang stock ay idinadagdag sa Inventory → Tanggap ng Stock → "Bagong tangke / accessories".</div></div>
      </div>
      <div v-else class="row g-2">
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
            <input v-model.number="addForm.depositAmount" type="number" min="0" step="0.01" class="form-control" placeholder="0" /></div>
          <div class="form-text">0 = pahiram na walang deposit</div>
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
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="addBusy || !addForm.brand || (!isAcc(addForm) && !addForm.size) || !addForm.refillPrice" @click="submitAdd">
          <span v-if="addBusy" class="spinner-border spinner-border-sm me-1"></span>Save
        </button>
      </template>
    </AppModal>

    <!-- ===== Edit ===== -->
    <AppModal v-if="editOpen" :title="editForm.label" icon="bi-pencil" @close="editOpen = false">
      <div v-if="editErr" class="alert alert-danger py-2 small">{{ editErr }}</div>

      <!-- Pangalan -->
      <div class="row g-2 mb-1">
        <template v-if="editForm.kind === 'ACCESSORY'">
          <div class="col-7">
            <label class="form-label small fw-semibold mb-1" for="edBrand">Pangalan ng item</label>
            <input id="edBrand" v-model="editForm.brand" type="text" maxlength="40" class="form-control form-control-sm" placeholder="hal. Hose" />
          </div>
          <div class="col-5">
            <label class="form-label small fw-semibold mb-1" for="edSize">Variant / size</label>
            <input id="edSize" v-model="editForm.size" type="text" maxlength="20" class="form-control form-control-sm" placeholder="Standard" />
          </div>
        </template>
        <template v-else>
          <div class="col-7">
            <label class="form-label small fw-semibold mb-1" for="edBrand">Brand</label>
            <select id="edBrand" v-model="editForm.brand" class="form-select form-select-sm">
              <option v-for="b in editBrands" :key="b" :value="b">{{ b }}</option>
            </select>
          </div>
          <div class="col-5">
            <label class="form-label small fw-semibold mb-1" for="edSize">Size</label>
            <select id="edSize" v-model="editForm.size" class="form-select form-select-sm">
              <option v-for="s in editSizes" :key="s" :value="s">{{ s }}</option>
            </select>
          </div>
        </template>
      </div>
      <div class="form-text mb-3">
        <template v-if="nameChanged"><i class="bi bi-info-circle me-1"></i>Ang mga lumang benta at resibo ay mananatili sa dating pangalan ({{ editForm.origBrand }} {{ editForm.origSize }}). Hindi nagbabago ang code/QR.</template>
        <template v-else-if="editForm.kind !== 'ACCESSORY'">Brand at size mula sa Settings.</template>
      </div>

      <div class="form-check form-switch mb-3">
        <input id="edActive" v-model="editForm.active" class="form-check-input" type="checkbox" />
        <label class="form-check-label small" for="edActive">Active (lumalabas sa POS at Inventory)</label>
      </div>
      <div v-if="!editForm.priced" class="alert alert-warning py-1 px-2 small">Wala pang presyo — lagyan muna sa <strong>Price Update</strong> bago i-activate.</div>
      <label class="form-label small fw-semibold">Low-stock alert (FULL ≤)</label>
      <input v-model.number="editForm.lowStockThreshold" type="number" min="0" step="1" class="form-control form-control-sm" style="max-width: 160px;" />
      <div class="form-text">Ang presyo ay binabago sa <strong>Price Update</strong> para may history.</div>
      <template #footer>
        <button class="btn btn-outline-danger btn-sm me-auto" :disabled="delBusy" title="Para lang sa hindi pa nagamit (walang benta o galaw ng stock)" @click="deleteProduct">
          <i class="bi bi-trash me-1"></i>Burahin
        </button>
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
          <div class="form-text">Sa Refill/Swap at New Set ng tangke (hindi sa deposit o accessories)</div>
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
              <td class="fw-semibold">
                {{ r.label }}
                <div><span v-if="r.acc" class="badge text-bg-light border me-1">Accessory</span><span v-if="!r.active" class="badge text-bg-secondary">Inactive</span></div>
              </td>
              <td v-for="f in UPD_FIELDS" :key="f">
                <template v-if="r.acc && ACC_NA.includes(f)"><span class="text-muted">—</span></template>
                <template v-else>
                  <input v-model="r[f]" type="number" min="0" step="0.01" class="form-control form-control-sm" :placeholder="COST.includes(f) ? 'hindi alam' : ''" />
                  <div class="text-muted" style="font-size: 0.7rem;">dati: {{ r.cur[f] === null ? '—' : formatPeso(r.cur[f]) }}</div>
                </template>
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
  
    <!-- ===== QR ng produkto ===== -->
    <AppModal v-if="qrOpen && qrProd" :title="`QR · ${qrProd.brand} ${qrProd.size}`" icon="bi-qr-code" @close="qrOpen = false">
      <div v-if="qrErr" class="alert alert-danger py-2 small">{{ qrErr }}</div>
      <div class="text-center mb-3">
        <img v-if="qrImg" :src="qrImg" :alt="`QR code ${qrProd.code}`" class="border rounded-3 p-2 bg-white" style="width: 220px; height: 220px;" />
        <div v-else class="py-5"><span class="spinner-border spinner-border-sm"></span></div>
        <div class="font-monospace fw-bold mt-1">{{ qrProd.code }}</div>
        <div class="small text-muted">{{ formatPeso(qrProd.refillPrice) }}<template v-if="isAcc(qrProd)"> / piraso</template></div>
      </div>
      <div class="row g-2 align-items-end mb-3">
        <div class="col-5">
          <label class="form-label small fw-semibold mb-1" for="qrCopies">Ilang label</label>
          <input id="qrCopies" v-model.number="qrForm.copies" type="number" min="1" max="96" class="form-control form-control-sm" />
        </div>
        <div class="col-7">
          <div class="form-check small mb-1">
            <input id="qrPrice" v-model="qrForm.withPrice" class="form-check-input" type="checkbox" />
            <label class="form-check-label" for="qrPrice">Isama ang presyo sa label</label>
          </div>
        </div>
      </div>
      <label class="form-label small fw-semibold mb-1" for="qrBarcode">Factory barcode <span class="fw-normal text-muted">(optional)</span></label>
      <div class="input-group input-group-sm">
        <input id="qrBarcode" v-model="qrForm.barcode" type="text" maxlength="40" class="form-control" placeholder="i-scan o i-type ang barcode na nasa pakete" autocomplete="off" />
        <button class="btn btn-outline-primary" :disabled="qrBusy || qrForm.barcode.trim() === (qrProd.barcode || '')" @click="saveBarcode">Save</button>
      </div>
      <div class="form-text">Kung may sariling barcode ang item, ilagay dito para ma-scan na hindi na kailangan ng QR label.</div>
      <template #footer>
        <button class="btn btn-light btn-sm me-auto" :disabled="!qrImg" @click="downloadQr"><i class="bi bi-download me-1"></i>PNG</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="qrBusy" @click="printOne">
          <span v-if="qrBusy" class="spinner-border spinner-border-sm me-1"></span><i v-else class="bi bi-printer me-1"></i>Print Label (PDF)
        </button>
      </template>
    </AppModal>

    <!-- ===== Print Labels ===== -->
    <AppModal v-if="lblOpen" title="Print QR Labels" icon="bi-printer" size="modal-lg" @close="lblOpen = false">
      <div v-if="lblErr" class="alert alert-danger py-2 small">{{ lblErr }}</div>
      <div class="d-flex flex-wrap gap-3 align-items-end mb-2">
        <div>
          <label class="form-label small fw-semibold mb-1" for="lblCopies">Ilang label kada produkto</label>
          <input id="lblCopies" v-model.number="lblForm.copies" type="number" min="1" max="96" class="form-control form-control-sm" style="max-width: 120px;" />
        </div>
        <div class="form-check small mb-1">
          <input id="lblPrice" v-model="lblForm.withPrice" class="form-check-input" type="checkbox" />
          <label class="form-check-label" for="lblPrice">Isama ang presyo</label>
        </div>
        <div class="ms-auto small">
          <button class="btn btn-link btn-sm p-0 me-2" @click="lblForm.ids = labelable.map((p) => p._id)">Lahat</button>
          <button class="btn btn-link btn-sm p-0 me-2" @click="lblForm.ids = labelable.filter(isAcc).map((p) => p._id)">Accessories lang</button>
          <button class="btn btn-link btn-sm p-0" @click="lblForm.ids = []">Wala</button>
        </div>
      </div>
      <div class="list-group small" style="max-height: 50vh; overflow: auto;">
        <label v-for="p in labelable" :key="p._id" class="list-group-item d-flex align-items-center gap-2">
          <input v-model="lblForm.ids" class="form-check-input m-0" type="checkbox" :value="p._id" />
          <span class="fw-semibold">{{ p.brand }} <span class="text-primary">{{ p.size }}</span></span>
          <span v-if="isAcc(p)" class="badge text-bg-light border">Accessory</span>
          <span class="ms-auto font-monospace text-muted">{{ p.code }}</span>
          <span class="text-muted">{{ formatPeso(p.refillPrice) }}</span>
        </label>
      </div>
      <div class="form-text">A4, 3 × 8 na label (24 kada pahina, ≈ 70 × 37 mm). Kapag nagbago ang presyo, mag-print ulit kung kasama ang presyo sa label.</div>
      <template #footer>
        <small class="text-muted me-auto">{{ lblCount }} label · {{ Math.ceil(lblCount / 24) || 0 }} pahina</small>
        <button class="btn btn-light btn-sm" @click="lblOpen = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="lblBusy || !lblForm.ids.length" @click="submitLabels">
          <span v-if="lblBusy" class="spinner-border spinner-border-sm me-1"></span><i v-else class="bi bi-printer me-1"></i>Gumawa ng PDF
        </button>
      </template>
    </AppModal>

    <ScanModal v-if="scanOpen" title="Scan → hanapin ang produkto" :status="scanStatus" @scan="goToScanned" @close="scanOpen = false" />
  </div>
</template>
