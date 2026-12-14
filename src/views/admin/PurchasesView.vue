<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import AppModal from "../../components/AppModal.vue";
import { formatPeso } from "../../composables/useMoney.js";

// ============================================================================
// Pagbili (Purchase Orders) — ADMIN. Ang backend ang nagse-save ng lahat ng
// halaga (total, average cost, balanse). Ang mga kalkulasyon dito ay PREVIEW lang
// (centavos) para makita agad kung tugma sa invoice.
// ============================================================================

const tab = ref("list");
const TABS = [
  ["list", "bi-receipt", "Mga Pagbili"],
  ["payables", "bi-hourglass-split", "Utang sa Supplier"],
  ["compare", "bi-bar-chart-steps", "Presyo ng Supplier"],
  ["suppliers", "bi-building", "Suppliers"],
];
const flash = ref("");
const error = ref("");
function notify(msg) { flash.value = msg; setTimeout(() => { if (flash.value === msg) flash.value = ""; }, 5000); }

const c = (v) => Math.round(Number(v || 0) * 100);
const p = (cents) => cents / 100;
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Manila" }) : "—");
const fmtDate = (d) => new Date(d).toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
const toDateInput = (d) => (d ? new Date(new Date(d).getTime() + 8 * 3600000).toISOString().slice(0, 10) : "");
const PAY_BADGE = { UNPAID: ["text-bg-danger", "Hindi pa bayad"], PARTIAL: ["text-bg-warning", "Partial"], PAID: ["text-bg-success", "Bayad na"] };
const METHODS = [["CASH", "Cash"], ["GCASH", "GCash"], ["BANK", "Bank"], ["CHECK", "Tseke"]];
const TYPE_LABEL = { REFILL: "Refill (exchange)", NEW: "Bago" };
// Pinagmulan ng pambayad — kailangang piliin (walang default)
const SOURCES = [
  ["OWNER", "Owner", "bi-person-badge", "Sariling pera ng may-ari — hindi apektado ang kaha"],
  ["KAHA", "Kaha", "bi-cash-stack", "Galing sa benta — ibabawas sa Cash sa kaha (o sa GCash/Bank) ngayong araw"],
];
const SOURCE_LABEL = { OWNER: "Owner", KAHA: "Kaha" };
// Ang tseke ay hindi galing sa kaha
const fixSource = (obj) => { if (obj.method === "CHECK" && obj.source === "KAHA") obj.source = "OWNER"; };
const isAcc = (x) => x?.kind === "ACCESSORY";

// ===================== Reference data =====================
const suppliers = ref([]);
const products = ref([]);
const invByProduct = ref(new Map());
async function loadRefs() {
  const [s, pr, inv] = await Promise.all([
    api.get("/suppliers", { params: { includeInactive: 1 } }),
    api.get("/products", { params: { includeInactive: 1 } }),
    api.get("/inventory", { params: { includeInactive: 1 } }),
  ]);
  suppliers.value = s.data;
  products.value = pr.data;
  invByProduct.value = new Map(inv.data.rows.map((r) => [String(r.product), r]));
}
const activeSuppliers = computed(() => suppliers.value.filter((s) => s.active));
const productById = (id) => products.value.find((x) => x._id === id);

// ===================== List =====================
const filters = reactive({ pay: "", supplier: "", q: "" });
const list = ref({ rows: [], summary: null });
const loading = ref(false);
async function loadList() {
  loading.value = true;
  error.value = "";
  try {
    const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
    list.value = (await api.get("/purchases", { params })).data;
  } catch (e) { error.value = errMsg(e); } finally { loading.value = false; }
}
watch(() => [filters.pay, filters.supplier], loadList);

// ===================== Payables =====================
const pay = ref(null);
async function loadPayables() {
  try { pay.value = (await api.get("/purchases/payables")).data; } catch (e) { error.value = errMsg(e); }
}

// ===================== Price compare =====================
const months = ref(6);
const compare = ref(null);
async function loadCompare() {
  try { compare.value = (await api.get("/purchases/price-compare", { params: { months: months.value } })).data; } catch (e) { error.value = errMsg(e); }
}
watch(months, loadCompare);

watch(tab, (t) => {
  if (t === "list") loadList();
  if (t === "payables") loadPayables();
  if (t === "compare") loadCompare();
});

// ===================== Bagong pagbili =====================
const newOpen = ref(false);
const newErr = ref("");
const newBusy = ref(false);
const newClientId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
let uid = 0;
const blankLine = () => ({ uid: ++uid, productId: "", receiveType: "REFILL", qty: 1, unitCost: "", invoiceAmount: "" });
const form = reactive({});
// Edit ng naka-save na PO: parehong form; null = bagong pagbili
const editPo = ref(null);
function openNew() {
  editPo.value = null;
  Object.assign(form, {
    clientId: newClientId(), supplierId: "", invoiceNo: "", invoiceDate: toDateInput(new Date()), dueDate: "",
    lines: [blankLine()], otherCharges: "", discount: "", invoiceTotal: "", notes: "",
    payNow: false, payment: { amount: "", method: "CASH", refNo: "", source: "" },
  });
  newErr.value = "";
  newOpen.value = true;
  loadRefs().catch(() => {});
}
const supplierOf = computed(() => suppliers.value.find((s) => s._id === form.supplierId));
const dueHint = computed(() => {
  const s = supplierOf.value;
  if (!s || !s.termsDays || form.dueDate) return "";
  const base = form.invoiceDate ? new Date(`${form.invoiceDate}T00:00:00+08:00`) : new Date();
  return `Auto: ${fmtDay(new Date(base.getTime() + s.termsDays * 86400000))} (terms ${s.termsDays} araw)`;
});
function openEdit(po) {
  editPo.value = po;
  Object.assign(form, {
    clientId: newClientId(), supplierId: String(po.supplier?._id || po.supplier), invoiceNo: po.invoiceNo || "",
    invoiceDate: toDateInput(po.invoiceDate), dueDate: toDateInput(po.dueDate),
    lines: po.lines.map((l) => ({ uid: ++uid, productId: String(l.product), receiveType: l.receiveType, qty: l.qty, unitCost: l.unitCost, invoiceAmount: l.invoiceAmount ?? "" })),
    otherCharges: po.otherCharges || "", discount: po.discount || "", invoiceTotal: po.invoiceTotal ?? "", notes: po.notes || "",
    payNow: false, payment: { amount: "", method: "CASH", refNo: "", source: "" },
  });
  newErr.value = "";
  detail.value = null;
  newOpen.value = true;
  loadRefs().catch(() => {});
}
function onLineProduct(l) {
  if (isAcc(productById(l.productId))) l.receiveType = "NEW";
}
const lineTotalC = (l) => c(l.unitCost) * (Number(l.qty) || 0);
const lineDiffC = (l) => (l.invoiceAmount === "" ? 0 : c(l.invoiceAmount) - lineTotalC(l));
const subtotalC = computed(() => (form.lines || []).reduce((s, l) => s + lineTotalC(l), 0));
const totalC = computed(() => subtotalC.value + c(form.otherCharges) - c(form.discount));
const totalDiffC = computed(() => (form.invoiceTotal === "" ? 0 : c(form.invoiceTotal) - totalC.value));
// Preview ng bagong average cost (ang backend ang may huling compute)
function costPreview(l) {
  const pr = productById(l.productId);
  if (!pr || !(Number(l.qty) > 0) || l.unitCost === "") return null;
  const field = isAcc(pr) || l.receiveType === "REFILL" ? "refillCost" : "newSetCost";
  const full = invByProduct.value.get(pr._id)?.fullQty || 0;
  const old = pr[field];
  const q = Number(l.qty);
  const next = old === null || old === undefined || full <= 0 ? c(l.unitCost) : Math.round((full * c(old) + q * c(l.unitCost)) / (full + q));
  return { field, full, old, next: p(next), label: field === "newSetCost" ? "cost kada new set" : isAcc(pr) ? "cost kada piraso" : "cost kada refill" };
}
const emptyShort = (l) => {
  if (l.receiveType !== "REFILL" || !l.productId) return false;
  const back = (editPo.value?.lines || []).filter((x) => String(x.product) === l.productId && x.receiveType === "REFILL").reduce((t, x) => t + x.qty, 0);
  return (invByProduct.value.get(l.productId)?.emptyQty || 0) + back < Number(l.qty);
};
const formReady = computed(() => form.supplierId && form.lines?.length && form.lines.every((l) => l.productId && Number(l.qty) >= 1 && l.unitCost !== "") && totalC.value >= 0
  && (!form.payNow || !(Number(form.payment.amount) > 0) || !!form.payment.source));

async function submitNew() {
  newErr.value = "";
  newBusy.value = true;
  try {
    const body = {
      clientId: form.clientId, supplierId: form.supplierId, invoiceNo: form.invoiceNo, notes: form.notes,
      invoiceDate: form.invoiceDate ? new Date(`${form.invoiceDate}T00:00:00+08:00`).toISOString() : undefined,
      dueDate: form.dueDate ? new Date(`${form.dueDate}T00:00:00+08:00`).toISOString() : undefined,
      otherCharges: form.otherCharges === "" ? 0 : Number(form.otherCharges),
      discount: form.discount === "" ? 0 : Number(form.discount),
      invoiceTotal: form.invoiceTotal === "" ? undefined : Number(form.invoiceTotal),
      lines: form.lines.map((l) => ({
        productId: l.productId, receiveType: l.receiveType, qty: Number(l.qty), unitCost: Number(l.unitCost),
        ...(l.invoiceAmount !== "" ? { invoiceAmount: Number(l.invoiceAmount) } : {}),
      })),
      ...(form.payNow && Number(form.payment.amount) > 0 ? { payment: { ...form.payment, amount: Number(form.payment.amount) } } : {}),
    };
    let data;
    if (editPo.value) {
      delete body.clientId;
      delete body.payment;
      data = (await api.put(`/purchases/${editPo.value._id}`, body)).data;
      newOpen.value = false;
      editPo.value = null;
      notify(`Na-edit ang PO #${data.poNo} — ${formatPeso(data.total)}.${data.edits?.at(-1)?.itemsChanged ? " Inayos ang stock at average cost." : ""}`);
    } else {
      data = (await api.post("/purchases", body)).data;
      newOpen.value = false;
      notify(`Naitala ang PO #${data.poNo} — ${formatPeso(data.total)}. Na-update ang stock at average cost.`);
    }
    tab.value = "list";
    await Promise.all([loadList(), loadRefs()]);
    openDetail(data);
  } catch (e) {
    newErr.value = errMsg(e, "Hindi ma-save.");
  } finally {
    newBusy.value = false;
  }
}
watch(() => form.payNow, (on) => { if (on && form.payment && form.payment.amount === "") form.payment.amount = p(totalC.value) || ""; });

// ===================== Detail / bayad / void =====================
const detail = ref(null);
const detErr = ref("");
const payForm = reactive({ amount: "", method: "CASH", refNo: "", note: "", paidAt: "", source: "" });
watch(() => payForm.method, () => fixSource(payForm));
watch(() => form.payment?.method, () => form.payment && fixSource(form.payment));
async function openDetail(po) {
  detErr.value = "";
  Object.assign(payForm, { amount: "", method: "CASH", refNo: "", note: "", paidAt: "", source: "" });
  detail.value = po;
  try { detail.value = (await api.get(`/purchases/${po._id}`)).data; } catch (e) { detErr.value = errMsg(e); }
}
async function refreshAfter(po, msg) {
  detail.value = po;
  notify(msg);
  await Promise.all([loadList(), pay.value ? loadPayables() : null]);
}
async function addPay() {
  detErr.value = "";
  try {
    const { data } = await api.post(`/purchases/${detail.value._id}/payments`, {
      amount: Number(payForm.amount), method: payForm.method, source: payForm.source, refNo: payForm.refNo, note: payForm.note,
      ...(payForm.paidAt ? { paidAt: new Date(`${payForm.paidAt}T12:00:00+08:00`).toISOString() } : {}),
    });
    const fromKaha = payForm.source === "KAHA";
    Object.assign(payForm, { amount: "", refNo: "", note: "", paidAt: "", source: "" });
    await refreshAfter(data, `Naitala ang bayad${fromKaha ? " (ibinawas sa kaha)" : " (galing sa owner)"}. Balanse: ${formatPeso(data.balance)}.`);
  } catch (e) { detErr.value = errMsg(e, "Hindi ma-save ang bayad."); }
}
async function voidPay(pm) {
  const reason = prompt(`I-void ang bayad na ${formatPeso(pm.amount)}? Dahilan:`);
  if (!reason) return;
  try {
    const { data } = await api.post(`/purchases/${detail.value._id}/payments/${pm._id}/void`, { reason });
    await refreshAfter(data, "Na-void ang bayad.");
  } catch (e) { detErr.value = errMsg(e); }
}
async function voidPo() {
  const reason = prompt(`I-void ang PO #${detail.value.poNo}? Ibabawas ulit ang stock. Dahilan:`);
  if (!reason) return;
  try {
    const { data } = await api.post(`/purchases/${detail.value._id}/void`, { reason });
    await refreshAfter(data, data.costNotRestored?.length
      ? `Na-void. Hindi ibinalik ang cost ng ${data.costNotRestored.join(", ")} dahil may mas bagong pagbili — i-check sa Price Update.`
      : "Na-void ang PO; naibalik ang stock at ang dating cost.");
    loadRefs().catch(() => {});
  } catch (e) { detErr.value = errMsg(e); }
}
const livePayments = computed(() => (detail.value?.payments || []));

// ===================== Suppliers =====================
const supOpen = ref(false);
const supErr = ref("");
const supForm = reactive({});
function openSupplier(s = null) {
  Object.assign(supForm, s
    ? { _id: s._id, name: s.name, contactPerson: s.contactPerson, contactNumber: s.contactNumber, address: s.address, termsDays: s.termsDays, notes: s.notes, active: s.active }
    : { _id: "", name: "", contactPerson: "", contactNumber: "", address: "", termsDays: 0, notes: "", active: true });
  supErr.value = "";
  supOpen.value = true;
}
async function saveSupplier() {
  supErr.value = "";
  try {
    const { _id, ...body } = supForm;
    const { data } = _id ? await api.patch(`/suppliers/${_id}`, body) : await api.post("/suppliers", body);
    supOpen.value = false;
    await loadRefs();
    if (newOpen.value && !_id) form.supplierId = data._id; // galing sa "Bagong pagbili"
    notify(`Na-save ang supplier ${data.name}.`);
  } catch (e) { supErr.value = errMsg(e, "Hindi ma-save."); }
}

onMounted(async () => {
  try { await loadRefs(); } catch (e) { error.value = errMsg(e); }
  loadList();
});
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-bag-check me-2 text-primary"></i>Purchase Orders</h5>
        <small class="text-muted">Itala ang invoice ng supplier: check ng compute, dagdag sa stock, average cost, at bayad</small>
      </div>
      <div class="d-flex gap-2">
        <button class="btn btn-outline-secondary btn-sm fw-semibold" @click="openSupplier()"><i class="bi bi-building-add me-1"></i>Supplier</button>
        <button class="btn btn-primary btn-sm fw-semibold" @click="openNew"><i class="bi bi-plus-lg me-1"></i>Bagong Pagbili</button>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>
    <div v-if="!suppliers.length" class="alert alert-info py-2 small">
      <i class="bi bi-info-circle me-1"></i>Magdagdag muna ng supplier (hal. refilling plant o distributor) bago magtala ng pagbili.
    </div>

    <ul class="nav nav-tabs small mb-3">
      <li v-for="t in TABS" :key="t[0]" class="nav-item">
        <button class="nav-link" :class="{ active: tab === t[0] }" @click="tab = t[0]"><i :class="['bi', t[1], 'me-1']"></i>{{ t[2] }}</button>
      </li>
    </ul>

    <!-- ===================== LIST ===================== -->
    <template v-if="tab === 'list'">
      <div class="d-flex flex-wrap gap-2 mb-2">
        <select v-model="filters.pay" class="form-select form-select-sm" style="max-width: 190px;" aria-label="Status ng bayad">
          <option value="">Lahat ng bayad</option>
          <option value="OPEN">May balanse pa</option>
          <option value="UNPAID">Hindi pa bayad</option>
          <option value="PARTIAL">Partial</option>
          <option value="PAID">Bayad na</option>
        </select>
        <select v-model="filters.supplier" class="form-select form-select-sm" style="max-width: 220px;" aria-label="Supplier">
          <option value="">Lahat ng supplier</option>
          <option v-for="s in suppliers" :key="s._id" :value="s._id">{{ s.name }}</option>
        </select>
        <div class="input-group input-group-sm" style="max-width: 240px;">
          <input v-model="filters.q" type="search" class="form-control" placeholder="Invoice no." @keyup.enter="loadList" />
          <button class="btn btn-outline-secondary" aria-label="Hanapin" @click="loadList"><i class="bi bi-search"></i></button>
        </div>
      </div>
      <div v-if="list.summary" class="row g-2 mb-2">
        <div v-for="k in [['total', 'Kabuuang binili', 'primary'], ['amountPaid', 'Nabayaran', 'success'], ['balance', 'Balanse (utang)', 'danger']]" :key="k[0]" class="col-6 col-md-3">
          <div class="card border-0 shadow-sm"><div class="card-body py-2">
            <small class="text-muted fw-semibold">{{ k[1] }}</small>
            <div class="fs-5 fw-bold" :class="`text-${k[2]}`">{{ formatPeso(list.summary[k[0]]) }}</div>
          </div></div>
        </div>
        <div class="col-6 col-md-3">
          <div class="card border-0 shadow-sm"><div class="card-body py-2">
            <small class="text-muted fw-semibold">Hindi tugma sa invoice</small>
            <div class="fs-5 fw-bold" :class="list.summary.mismatches ? 'text-warning' : ''">{{ list.summary.mismatches }}</div>
          </div></div>
        </div>
      </div>
      <div class="card border-0 shadow-sm">
        <div v-if="loading" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
        <div v-else-if="!list.rows.length" class="text-center text-muted py-5 small">Wala pang pagbili.</div>
        <div v-else class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light"><tr>
              <th>PO</th><th>Petsa</th><th>Supplier</th><th>Invoice</th><th>Items</th>
              <th class="text-end">Total</th><th class="text-end">Balanse</th><th>Bayad</th><th>Due</th>
            </tr></thead>
            <tbody>
              <tr v-for="r in list.rows" :key="r._id" role="button" :class="{ 'opacity-50': r.status === 'VOIDED' }" @click="openDetail(r)">
                <td class="fw-semibold">#{{ r.poNo }}</td>
                <td class="text-nowrap">{{ fmtDay(r.receivedAt) }}</td>
                <td>{{ r.supplierName }}</td>
                <td>{{ r.invoiceNo || "—" }} <i v-if="r.hasMismatch" class="bi bi-exclamation-triangle-fill text-warning" title="Hindi tugma sa invoice"></i></td>
                <td class="text-muted">{{ r.lines.map((l) => `${l.qty}× ${l.brand} ${l.size}`).join(", ") }}</td>
                <td class="text-end fw-semibold">{{ formatPeso(r.total) }}</td>
                <td class="text-end" :class="r.balance > 0 ? 'text-danger fw-semibold' : 'text-muted'">{{ formatPeso(r.balance) }}</td>
                <td>
                  <span v-if="r.status === 'VOIDED'" class="badge text-bg-secondary">Voided</span>
                  <span v-else class="badge" :class="PAY_BADGE[r.paymentStatus][0]">{{ PAY_BADGE[r.paymentStatus][1] }}</span>
                </td>
                <td class="text-nowrap">{{ fmtDay(r.dueDate) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- ===================== PAYABLES ===================== -->
    <template v-else-if="tab === 'payables'">
      <div v-if="!pay" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
      <template v-else>
        <div class="row g-2 mb-3">
          <div class="col-6 col-md-4"><div class="card border-0 shadow-sm"><div class="card-body py-2">
            <small class="text-muted fw-semibold">Kabuuang utang sa supplier</small>
            <div class="fs-4 fw-bold text-danger">{{ formatPeso(pay.totals.balance) }}</div>
            <small class="text-muted">{{ pay.totals.count }} PO na may balanse</small>
          </div></div></div>
          <div class="col-6 col-md-4"><div class="card border-0 shadow-sm"><div class="card-body py-2">
            <small class="text-muted fw-semibold">Lampas na sa due date</small>
            <div class="fs-4 fw-bold" :class="pay.totals.overdue ? 'text-danger' : ''">{{ formatPeso(pay.totals.overdue) }}</div>
          </div></div></div>
        </div>
        <div v-if="!pay.open.length" class="text-center text-muted py-5 small"><i class="bi bi-check-circle text-success me-1"></i>Walang utang sa supplier.</div>
        <template v-else>
          <div class="card border-0 shadow-sm mb-3">
            <div class="table-responsive">
              <table class="table align-middle mb-0 small">
                <thead class="table-light"><tr><th>Supplier</th><th class="text-center">PO</th><th class="text-end">Balanse</th><th class="text-end">Overdue</th><th>Susunod na due</th></tr></thead>
                <tbody>
                  <tr v-for="s in pay.suppliers" :key="s.supplier">
                    <td class="fw-semibold">{{ s.supplierName }}</td>
                    <td class="text-center">{{ s.count }}</td>
                    <td class="text-end fw-semibold">{{ formatPeso(s.balance) }}</td>
                    <td class="text-end" :class="s.overdue ? 'text-danger fw-semibold' : 'text-muted'">{{ s.overdue ? formatPeso(s.overdue) : "—" }}</td>
                    <td>{{ fmtDay(s.nextDue) }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div class="card border-0 shadow-sm">
            <div class="card-header bg-white small fw-semibold">Mga PO na may balanse</div>
            <div class="table-responsive">
              <table class="table table-hover align-middle mb-0 small">
                <thead class="table-light"><tr><th>PO</th><th>Supplier</th><th>Invoice</th><th>Due</th><th class="text-end">Total</th><th class="text-end">Balanse</th><th></th></tr></thead>
                <tbody>
                  <tr v-for="r in pay.open" :key="r._id" :class="{ 'table-danger': r.overdue }">
                    <td class="fw-semibold">#{{ r.poNo }}</td>
                    <td>{{ r.supplierName }}</td>
                    <td>{{ r.invoiceNo || "—" }}</td>
                    <td class="text-nowrap">{{ fmtDay(r.dueDate) }} <span v-if="r.overdue" class="badge text-bg-danger">Overdue</span></td>
                    <td class="text-end">{{ formatPeso(r.total) }}</td>
                    <td class="text-end fw-semibold text-danger">{{ formatPeso(r.balance) }}</td>
                    <td class="text-end"><button class="btn btn-sm btn-outline-success" @click="openDetail(r)"><i class="bi bi-cash me-1"></i>Bayaran</button></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </template>
      </template>
    </template>

    <!-- ===================== PRICE COMPARE ===================== -->
    <template v-else-if="tab === 'compare'">
      <div class="d-flex align-items-center gap-2 mb-2 small">
        <span class="text-muted">Mula sa mga pagbili sa nakaraang</span>
        <select v-model.number="months" class="form-select form-select-sm" style="width: auto;" aria-label="Ilang buwan">
          <option v-for="m in [1, 3, 6, 12, 24]" :key="m" :value="m">{{ m }} buwan</option>
        </select>
      </div>
      <div v-if="!compare" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
      <div v-else-if="!compare.rows.length" class="text-center text-muted py-5 small">Wala pang pagbili sa panahong ito.</div>
      <div v-else class="row g-3">
        <div v-for="g in compare.rows" :key="`${g.product}:${g.receiveType}`" class="col-12 col-lg-6">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-start mb-2">
                <div>
                  <div class="fw-bold">{{ g.brand }} <span class="text-primary">{{ g.size }}</span></div>
                  <small class="text-muted">{{ isAcc(g) ? "Accessory (kada piraso)" : TYPE_LABEL[g.receiveType] }}</small>
                </div>
                <div v-if="g.suppliers.length > 1" class="text-end small">
                  <span class="badge text-bg-success"><i class="bi bi-trophy me-1"></i>{{ g.cheapestName }}</span>
                  <div class="text-muted mt-1">Tipid {{ formatPeso(g.spread) }} / pc kumpara sa pinakamahal</div>
                </div>
              </div>
              <table class="table table-sm small mb-0 align-middle">
                <thead><tr><th>Supplier</th><th class="text-end">Huling presyo</th><th class="text-end">Avg</th><th class="text-end">Min–Max</th><th class="text-end">Dami</th></tr></thead>
                <tbody>
                  <tr v-for="(s, i) in g.suppliers" :key="s.supplier" :class="{ 'table-success': i === 0 && g.suppliers.length > 1 }">
                    <td>{{ s.supplierName }}<div class="text-muted" style="font-size: 0.7rem;">{{ fmtDay(s.lastAt) }} · PO #{{ s.lastPoNo }}</div></td>
                    <td class="text-end fw-semibold">{{ formatPeso(s.last) }}</td>
                    <td class="text-end">{{ formatPeso(s.avg) }}</td>
                    <td class="text-end text-muted text-nowrap">{{ formatPeso(s.min) }}–{{ formatPeso(s.max) }}</td>
                    <td class="text-end">{{ s.qty }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </template>

    <!-- ===================== SUPPLIERS ===================== -->
    <template v-else-if="tab === 'suppliers'">
      <div class="card border-0 shadow-sm">
        <div v-if="!suppliers.length" class="text-center text-muted py-5 small">Wala pang supplier.</div>
        <div v-else class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light"><tr><th>Pangalan</th><th>Contact</th><th>Address</th><th class="text-center">Terms</th><th></th></tr></thead>
            <tbody>
              <tr v-for="s in suppliers" :key="s._id" :class="{ 'opacity-50': !s.active }">
                <td class="fw-semibold">{{ s.name }} <span v-if="!s.active" class="badge text-bg-secondary">Inactive</span></td>
                <td>{{ [s.contactPerson, s.contactNumber].filter(Boolean).join(" · ") || "—" }}</td>
                <td class="text-muted">{{ s.address || "—" }}</td>
                <td class="text-center">{{ s.termsDays ? `${s.termsDays} araw` : "COD" }}</td>
                <td class="text-end"><button class="btn btn-sm btn-outline-primary" title="Edit" @click="openSupplier(s)"><i class="bi bi-pencil"></i></button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>

    <!-- ===================== MODAL: Bagong pagbili ===================== -->
    <AppModal v-if="newOpen" :title="editPo ? `I-edit ang PO #${editPo.poNo}` : 'Bagong Pagbili (Purchase Order)'" :icon="editPo ? 'bi-pencil-square' : 'bi-bag-plus'" size="modal-xl" @close="newOpen = false">
      <div v-if="editPo" class="alert alert-info py-2 small">
        <i class="bi bi-info-circle me-1"></i>Kapag binago ang item (product, uri, dami, presyo), ibabalik muna ang dating stock at average cost, tapos ilalapat ang bago. Mananatili ang mga bayad.
        <span v-if="editPo.amountPaid > 0">Hindi puwedeng bumaba ang total sa nabayaran na ({{ formatPeso(editPo.amountPaid) }}).</span>
      </div>
      <div v-if="newErr" class="alert alert-danger py-2 small">{{ newErr }}</div>
      <div class="row g-2 mb-3">
        <div class="col-12 col-md-4">
          <label class="form-label small fw-semibold" for="poSup">Supplier *</label>
          <div class="input-group input-group-sm">
            <select id="poSup" v-model="form.supplierId" class="form-select">
              <option value="" disabled>Piliin…</option>
              <option v-for="s in activeSuppliers" :key="s._id" :value="s._id">{{ s.name }}</option>
            </select>
            <button class="btn btn-outline-secondary" type="button" title="Bagong supplier" @click="openSupplier()"><i class="bi bi-plus-lg"></i></button>
          </div>
        </div>
        <div class="col-6 col-md-2">
          <label class="form-label small fw-semibold" for="poInv">Invoice / DR no.</label>
          <input id="poInv" v-model="form.invoiceNo" type="text" maxlength="60" class="form-control form-control-sm" />
        </div>
        <div class="col-6 col-md-3">
          <label class="form-label small fw-semibold" for="poDate">Petsa ng invoice</label>
          <input id="poDate" v-model="form.invoiceDate" type="date" class="form-control form-control-sm" />
        </div>
        <div class="col-12 col-md-3">
          <label class="form-label small fw-semibold" for="poDue">Due date (bayaran bago)</label>
          <input id="poDue" v-model="form.dueDate" type="date" class="form-control form-control-sm" />
          <div v-if="dueHint" class="form-text">{{ dueHint }}</div>
        </div>
      </div>

      <!-- Mga item: grid na may label (card kada item sa phone; isang hilera sa malaking screen) -->
      <div class="po-lines mb-1">
        <div class="row g-2 po-head d-none d-lg-flex small fw-semibold text-muted px-2">
          <div class="col-lg-3">Product</div><div class="col-lg-2">Uri</div><div class="col-lg-1">Dami</div>
          <div class="col-lg-2">Presyo / pc</div><div class="col-lg-1 text-end">Compute</div><div class="col-lg-2">Halaga sa invoice</div><div class="col-lg-1"></div>
        </div>
        <div v-for="(l, i) in form.lines" :key="l.uid" class="po-line border rounded-3 p-2 mb-2">
          <div class="row g-2 align-items-end">
            <div class="col-12 col-lg-3">
              <label class="po-lbl" :for="`poProd${l.uid}`">Product</label>
              <select :id="`poProd${l.uid}`" v-model="l.productId" class="form-select form-select-sm" :aria-label="`Product ${i + 1}`" @change="onLineProduct(l)">
                <option value="" disabled>Piliin…</option>
                <optgroup label="LPG"><option v-for="x in products.filter((y) => !isAcc(y))" :key="x._id" :value="x._id">{{ x.brand }} {{ x.size }}{{ x.active ? "" : " (inactive)" }}</option></optgroup>
                <optgroup label="Accessories"><option v-for="x in products.filter(isAcc)" :key="x._id" :value="x._id">{{ x.brand }} {{ x.size }}{{ x.active ? "" : " (inactive)" }}</option></optgroup>
              </select>
            </div>
            <div class="col-12 col-sm-6 col-lg-2">
              <label class="po-lbl" :for="`poType${l.uid}`">Uri</label>
              <!-- Accessories: laging bagong piraso (walang refill/exchange) -->
              <div v-if="isAcc(productById(l.productId))" class="form-control form-control-sm bg-light text-muted text-truncate" :aria-label="`Uri ${i + 1}`" title="Ang accessories ay laging bagong piraso (walang refill/exchange)">Accessory (bago)</div>
              <select v-else :id="`poType${l.uid}`" v-model="l.receiveType" class="form-select form-select-sm" :aria-label="`Uri ${i + 1}`">
                <option value="REFILL">Refill (exchange)</option>
                <option value="NEW">Bago (new set)</option>
              </select>
            </div>
            <div class="col-4 col-sm-2 col-lg-1">
              <label class="po-lbl" :for="`poQty${l.uid}`">Dami</label>
              <input :id="`poQty${l.uid}`" v-model.number="l.qty" type="number" min="1" step="1" inputmode="numeric" class="form-control form-control-sm" :aria-label="`Dami ${i + 1}`" />
            </div>
            <div class="col-8 col-sm-4 col-lg-2">
              <label class="po-lbl" :for="`poCost${l.uid}`">Presyo / pc</label>
              <input :id="`poCost${l.uid}`" v-model="l.unitCost" type="number" min="0" step="0.01" inputmode="decimal" class="form-control form-control-sm" :aria-label="`Presyo ${i + 1}`" />
            </div>
            <div class="col-6 col-lg-1 text-lg-end">
              <span class="po-lbl">Compute</span>
              <div class="fw-semibold small py-1">{{ formatPeso(p(lineTotalC(l))) }}</div>
            </div>
            <div class="col-6 col-lg-2">
              <label class="po-lbl" :for="`poInvAmt${l.uid}`">Halaga sa invoice</label>
              <input :id="`poInvAmt${l.uid}`" v-model="l.invoiceAmount" type="number" min="0" step="0.01" inputmode="decimal" class="form-control form-control-sm" placeholder="opsyonal"
                :class="{ 'is-invalid': lineDiffC(l) !== 0 }" :aria-label="`Halaga sa invoice ${i + 1}`" />
            </div>
            <div class="col-12 col-lg-1 text-end">
              <button class="btn btn-sm btn-link text-danger" :disabled="form.lines.length === 1" :aria-label="`Tanggalin ${i + 1}`" @click="form.lines.splice(i, 1)"><i class="bi bi-trash"></i><span class="d-lg-none ms-1">Tanggalin</span></button>
            </div>
          </div>
          <div v-if="l.productId" class="small text-muted mt-1">
            <span v-if="costPreview(l)">
              <i class="bi bi-calculator me-1"></i>{{ costPreview(l).label }}:
              {{ costPreview(l).old == null ? "wala pa" : formatPeso(costPreview(l).old) }} ({{ costPreview(l).full }} full) →
              <strong class="text-body">≈ {{ formatPeso(costPreview(l).next) }}</strong>
            </span>
            <span v-if="lineDiffC(l) !== 0" class="text-danger ms-2"><i class="bi bi-exclamation-triangle me-1"></i>Invoice {{ lineDiffC(l) > 0 ? "mas mataas" : "mas mababa" }} ng {{ formatPeso(Math.abs(p(lineDiffC(l)))) }}</span>
            <span v-if="emptyShort(l)" class="text-danger ms-2"><i class="bi bi-exclamation-circle me-1"></i>Kulang ang empty ({{ invByProduct.get(l.productId)?.emptyQty || 0 }}) para sa exchange</span>
          </div>
        </div>
      </div>
      <button class="btn btn-sm btn-link px-0 mb-3" @click="form.lines.push(blankLine())"><i class="bi bi-plus-lg me-1"></i>Isa pang item</button>

      <div class="row g-3">
        <div class="col-12 col-md-6">
          <div class="row g-2">
            <div class="col-6">
              <label class="form-label small fw-semibold" for="poOther">Ibang singil (hauling, atbp.)</label>
              <input id="poOther" v-model="form.otherCharges" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="0" />
            </div>
            <div class="col-6">
              <label class="form-label small fw-semibold" for="poDisc">Discount</label>
              <input id="poDisc" v-model="form.discount" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="0" />
            </div>
            <div class="col-12">
              <label class="form-label small fw-semibold" for="poNotes">Note</label>
              <input id="poNotes" v-model="form.notes" type="text" maxlength="300" class="form-control form-control-sm" />
            </div>
            <div v-if="!editPo" class="col-12">
              <div class="form-check form-switch">
                <input id="poPayNow" v-model="form.payNow" class="form-check-input" type="checkbox" />
                <label class="form-check-label small fw-semibold" for="poPayNow">May bayad na ngayon</label>
              </div>
              <template v-if="form.payNow">
                <div class="d-flex gap-2 mt-1">
                  <input v-model="form.payment.amount" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="Halaga" aria-label="Halaga ng bayad" />
                  <select v-model="form.payment.method" class="form-select form-select-sm" aria-label="Paraan">
                    <option v-for="m in METHODS" :key="m[0]" :value="m[0]">{{ m[1] }}</option>
                  </select>
                  <input v-model="form.payment.refNo" type="text" maxlength="60" class="form-control form-control-sm" placeholder="Ref / check no." aria-label="Ref no." />
                </div>
                <div class="small fw-semibold mt-2">Saan galing ang pambayad? *</div>
                <div class="btn-group btn-group-sm w-100 mt-1" role="group" aria-label="Pinagmulan ng bayad">
                  <button v-for="s in SOURCES" :key="s[0]" type="button" class="btn" :title="s[3]"
                    :disabled="s[0] === 'KAHA' && form.payment.method === 'CHECK'"
                    :class="form.payment.source === s[0] ? 'btn-dark' : 'btn-outline-dark'" @click="form.payment.source = s[0]">
                    <i :class="['bi', s[2], 'me-1']"></i>{{ s[1] }}
                  </button>
                </div>
                <div class="form-text">{{ SOURCES.find((s) => s[0] === form.payment.source)?.[3] || "Piliin: Owner (sariling pera) o Kaha (galing sa benta)." }}</div>
              </template>
            </div>
          </div>
        </div>
        <div class="col-12 col-md-6">
          <div class="bg-light rounded-3 p-3 small">
            <div class="d-flex justify-content-between"><span>Subtotal (compute)</span><span>{{ formatPeso(p(subtotalC)) }}</span></div>
            <div v-if="c(form.otherCharges)" class="d-flex justify-content-between"><span>Ibang singil</span><span>{{ formatPeso(form.otherCharges) }}</span></div>
            <div v-if="c(form.discount)" class="d-flex justify-content-between text-success"><span>Discount</span><span>−{{ formatPeso(form.discount) }}</span></div>
            <div class="d-flex justify-content-between fw-bold fs-6 border-top pt-1 mt-1"><span>Total (compute)</span><span>{{ formatPeso(p(totalC)) }}</span></div>
            <div class="d-flex align-items-center gap-2 mt-2">
              <label class="text-nowrap fw-semibold" for="poInvTotal">Total sa invoice</label>
              <input id="poInvTotal" v-model="form.invoiceTotal" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="ilagay para ma-check" />
            </div>
            <div v-if="form.invoiceTotal !== ''" class="mt-2 fw-semibold" :class="totalDiffC === 0 ? 'text-success' : 'text-danger'">
              <template v-if="totalDiffC === 0"><i class="bi bi-check-circle me-1"></i>Tugma sa invoice</template>
              <template v-else><i class="bi bi-exclamation-triangle me-1"></i>Hindi tugma: ang invoice ay {{ totalDiffC > 0 ? "mas mataas" : "mas mababa" }} ng {{ formatPeso(Math.abs(p(totalDiffC))) }}. I-check sa supplier.</template>
            </div>
          </div>
        </div>
      </div>
      <template #footer>
        <small class="text-muted me-auto">{{ editPo ? "Pag-save: aayusin ang stock at average cost ayon sa bagong item." : "Pag-save: dadagdag sa stock at ia-update ang average cost." }}</small>
        <button class="btn btn-light btn-sm" @click="newOpen = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="newBusy || !formReady || form.lines.some(emptyShort)" @click="submitNew">
          <span v-if="newBusy" class="spinner-border spinner-border-sm me-1"></span>{{ editPo ? "I-save ang pagbabago" : "I-save ang Pagbili" }}
        </button>
      </template>
    </AppModal>

    <!-- ===================== MODAL: Detail ===================== -->
    <AppModal v-if="detail" :title="`PO #${detail.poNo} · ${detail.supplierName}`" icon="bi-receipt" size="modal-lg" @close="detail = null">
      <div v-if="detErr" class="alert alert-danger py-2 small">{{ detErr }}</div>
      <div class="d-flex flex-wrap gap-3 small mb-2">
        <div><span class="text-muted">Invoice:</span> <strong>{{ detail.invoiceNo || "—" }}</strong> ({{ fmtDay(detail.invoiceDate) }})</div>
        <div><span class="text-muted">Natanggap:</span> {{ fmtDate(detail.receivedAt) }}</div>
        <div><span class="text-muted">Due:</span> {{ fmtDay(detail.dueDate) }}</div>
        <div><span class="text-muted">Ni:</span> {{ detail.createdByName }}</div>
      </div>
      <div v-if="detail.status === 'VOIDED'" class="alert alert-secondary py-1 px-2 small">Voided {{ fmtDate(detail.voidedAt) }} ni {{ detail.voidedByName }}: {{ detail.voidReason }}</div>
      <div v-if="detail.edits?.length" class="small text-muted mb-2">
        <i class="bi bi-pencil me-1"></i>Na-edit {{ detail.edits.length }}× · huli ni {{ detail.edits.at(-1).byName }}, {{ fmtDate(detail.edits.at(-1).at) }}.
        <span :title="detail.edits.at(-1).before?.lines?.join('\n')">Dati: {{ formatPeso(detail.edits.at(-1).before?.total || 0) }}</span>
      </div>
      <div v-if="detail.status !== 'VOIDED' && detail.hasMismatch" class="alert alert-warning py-1 px-2 small"><i class="bi bi-exclamation-triangle me-1"></i>May hindi tugma sa invoice — tingnan ang mga pulang halaga.</div>

      <div class="table-responsive">
        <table class="table table-sm small align-middle">
          <thead class="table-light"><tr><th>Item</th><th>Uri</th><th class="text-end">Dami</th><th class="text-end">Presyo</th><th class="text-end">Halaga</th><th class="text-end">Invoice</th><th>Average cost</th></tr></thead>
          <tbody>
            <tr v-for="(l, i) in detail.lines" :key="i">
              <td class="fw-semibold">{{ l.brand }} {{ l.size }}</td>
              <td>{{ isAcc(l) ? "Accessory" : TYPE_LABEL[l.receiveType] }}</td>
              <td class="text-end">{{ l.qty }}</td>
              <td class="text-end">{{ formatPeso(l.unitCost) }}</td>
              <td class="text-end fw-semibold">{{ formatPeso(l.lineTotal) }}</td>
              <td class="text-end" :class="{ 'text-danger fw-semibold': l.lineDiff }">{{ l.invoiceAmount == null ? "—" : formatPeso(l.invoiceAmount) }}</td>
              <td class="text-nowrap text-muted">{{ l.costBefore == null ? "wala" : formatPeso(l.costBefore) }} → <strong class="text-body">{{ formatPeso(l.costAfter) }}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="row small mb-3">
        <div class="col-md-6 offset-md-6">
          <div class="d-flex justify-content-between"><span>Subtotal</span><span>{{ formatPeso(detail.subtotal) }}</span></div>
          <div v-if="detail.otherCharges" class="d-flex justify-content-between"><span>Ibang singil</span><span>{{ formatPeso(detail.otherCharges) }}</span></div>
          <div v-if="detail.discount" class="d-flex justify-content-between text-success"><span>Discount</span><span>−{{ formatPeso(detail.discount) }}</span></div>
          <div class="d-flex justify-content-between fw-bold border-top pt-1"><span>Total</span><span>{{ formatPeso(detail.total) }}</span></div>
          <div v-if="detail.invoiceTotal != null" class="d-flex justify-content-between" :class="detail.totalDiff ? 'text-danger fw-semibold' : 'text-success'">
            <span>Total sa invoice</span><span>{{ formatPeso(detail.invoiceTotal) }}<template v-if="detail.totalDiff"> ({{ detail.totalDiff > 0 ? "+" : "" }}{{ formatPeso(detail.totalDiff) }})</template></span>
          </div>
          <div class="d-flex justify-content-between"><span>Nabayaran</span><span>{{ formatPeso(detail.amountPaid) }}</span></div>
          <div class="d-flex justify-content-between fw-bold" :class="detail.balance > 0 ? 'text-danger' : 'text-success'"><span>Balanse</span><span>{{ formatPeso(detail.balance) }}</span></div>
        </div>
      </div>

      <h6 class="fw-bold small mb-1">Mga bayad</h6>
      <div v-if="!livePayments.length" class="text-muted small mb-2">Wala pang bayad.</div>
      <table v-else class="table table-sm small align-middle mb-2">
        <tbody>
          <tr v-for="pm in livePayments" :key="pm._id" :class="{ 'text-decoration-line-through text-muted': pm.voided }">
            <td class="text-nowrap">{{ fmtDay(pm.paidAt) }}</td>
            <td>
              {{ METHODS.find((m) => m[0] === pm.method)?.[1] }} {{ pm.refNo }}
              <span class="badge ms-1" :class="pm.source === 'KAHA' ? 'text-bg-warning' : 'text-bg-light border'">{{ SOURCE_LABEL[pm.source] || "Owner" }}</span>
            </td>
            <td class="text-muted">{{ pm.note }}<span v-if="pm.voided"> · void: {{ pm.voidReason }}</span></td>
            <td class="text-end fw-semibold">{{ formatPeso(pm.amount) }}</td>
            <td class="text-end"><button v-if="!pm.voided && detail.status === 'ACTIVE'" class="btn btn-sm btn-link text-danger p-0" @click="voidPay(pm)">Void</button></td>
          </tr>
        </tbody>
      </table>
      <div v-if="detail.status === 'ACTIVE' && detail.balance > 0" class="row g-2 align-items-end border rounded-3 p-2 mx-0">
        <div class="col-6 col-md-3">
          <label class="form-label small mb-0 text-muted" for="pfAmt">Halaga</label>
          <input id="pfAmt" v-model="payForm.amount" type="number" min="0" step="0.01" class="form-control form-control-sm" :placeholder="String(detail.balance)" />
        </div>
        <div class="col-6 col-md-2">
          <label class="form-label small mb-0 text-muted" for="pfMethod">Paraan</label>
          <select id="pfMethod" v-model="payForm.method" class="form-select form-select-sm"><option v-for="m in METHODS" :key="m[0]" :value="m[0]">{{ m[1] }}</option></select>
        </div>
        <div class="col-6 col-md-3">
          <label class="form-label small mb-0 text-muted" for="pfRef">Ref / check no.</label>
          <input id="pfRef" v-model="payForm.refNo" type="text" maxlength="60" class="form-control form-control-sm" />
        </div>
        <div class="col-6 col-md-2">
          <label class="form-label small mb-0 text-muted" for="pfDate">Petsa</label>
          <input id="pfDate" v-model="payForm.paidAt" type="date" class="form-control form-control-sm" />
        </div>
        <div class="col-12 col-md-10">
          <label class="form-label small mb-0 text-muted d-block">Saan galing ang pambayad? *</label>
          <div class="btn-group btn-group-sm" role="group" aria-label="Pinagmulan ng bayad">
            <button v-for="s in SOURCES" :key="s[0]" type="button" class="btn" :title="s[3]"
              :disabled="s[0] === 'KAHA' && payForm.method === 'CHECK'"
              :class="payForm.source === s[0] ? 'btn-dark' : 'btn-outline-dark'" @click="payForm.source = s[0]">
              <i :class="['bi', s[2], 'me-1']"></i>{{ s[1] }}
            </button>
          </div>
          <small class="text-muted ms-2">{{ SOURCES.find((s) => s[0] === payForm.source)?.[3] || "" }}</small>
        </div>
        <div class="col-12 col-md-2">
          <button class="btn btn-success btn-sm w-100 fw-semibold" :disabled="!(Number(payForm.amount) > 0) || !payForm.source" @click="addPay">Itala ang bayad</button>
        </div>
        <div class="col-12"><button class="btn btn-link btn-sm p-0" @click="payForm.amount = detail.balance">Bayaran lahat ({{ formatPeso(detail.balance) }})</button></div>
      </div>
      <template #footer>
        <button v-if="detail.status === 'ACTIVE'" class="btn btn-outline-danger btn-sm me-auto" :disabled="detail.amountPaid > 0"
          :title="detail.amountPaid > 0 ? 'I-void muna ang mga bayad' : 'Ibabawas ulit ang stock'" @click="voidPo">
          <i class="bi bi-x-circle me-1"></i>I-void ang PO
        </button>
        <button v-if="detail.status === 'ACTIVE'" class="btn btn-outline-primary btn-sm" @click="openEdit(detail)"><i class="bi bi-pencil-square me-1"></i>I-edit</button>
        <button class="btn btn-light btn-sm" @click="detail = null">Isara</button>
      </template>
    </AppModal>

    <!-- ===================== MODAL: Supplier ===================== -->
    <AppModal v-if="supOpen" :title="supForm._id ? 'Edit Supplier' : 'Bagong Supplier'" icon="bi-building" @close="supOpen = false">
      <div v-if="supErr" class="alert alert-danger py-2 small">{{ supErr }}</div>
      <div class="row g-2">
        <div class="col-12">
          <label class="form-label small fw-semibold" for="supName">Pangalan *</label>
          <input id="supName" v-model="supForm.name" type="text" maxlength="100" class="form-control form-control-sm" placeholder="hal. Petron Refilling Plant" />
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold" for="supPerson">Contact person</label>
          <input id="supPerson" v-model="supForm.contactPerson" type="text" maxlength="80" class="form-control form-control-sm" />
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold" for="supNum">Contact no.</label>
          <input id="supNum" v-model="supForm.contactNumber" type="tel" maxlength="30" class="form-control form-control-sm" />
        </div>
        <div class="col-12">
          <label class="form-label small fw-semibold" for="supAddr">Address</label>
          <input id="supAddr" v-model="supForm.address" type="text" maxlength="200" class="form-control form-control-sm" />
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold" for="supTerms">Terms (araw)</label>
          <input id="supTerms" v-model.number="supForm.termsDays" type="number" min="0" max="365" class="form-control form-control-sm" />
          <div class="form-text">0 = COD. Hal. 30 = due 30 araw pagkatapos ng invoice.</div>
        </div>
        <div class="col-6 d-flex align-items-end">
          <div v-if="supForm._id" class="form-check form-switch">
            <input id="supActive" v-model="supForm.active" class="form-check-input" type="checkbox" />
            <label class="form-check-label small" for="supActive">Active</label>
          </div>
        </div>
        <div class="col-12">
          <label class="form-label small fw-semibold" for="supNotes">Note</label>
          <input id="supNotes" v-model="supForm.notes" type="text" maxlength="300" class="form-control form-control-sm" />
        </div>
      </div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="supOpen = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="!supForm.name || supForm.name.trim().length < 2" @click="saveSupplier">Save</button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.po-lbl { display: block; font-size: 0.72rem; font-weight: 600; color: var(--bs-secondary-color); margin-bottom: 0.15rem; }
@media (min-width: 992px) {
  .po-lbl { display: none; }
  .po-line { border: 0 !important; border-bottom: 1px solid var(--bs-border-color) !important; border-radius: 0 !important; margin-bottom: 0 !important; }
}
</style>
