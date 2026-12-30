<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import CashDrawerButton from "../../components/CashDrawerButton.vue";
import ReceiptModal from "../../components/ReceiptModal.vue";
import StatementModal from "../../components/StatementModal.vue";
import GiveawayModal from "../../components/GiveawayModal.vue";
import EditDepositModal from "../../components/EditDepositModal.vue";
import CustomerPinMap from "../../components/CustomerPinMap.vue";
import DueScheduleEditor from "../../components/DueScheduleEditor.vue";
import { DUE_STATUS, fmtDueDay, dueWhen, dueError, duePayload } from "../../utils/utangDue.js";
import CustomerDiscountFields from "../../components/CustomerDiscountFields.vue";
import { discountForm, discountPayload, DISCOUNT_SOURCE } from "../../utils/customerDiscount.js";
import { formatPeso } from "../../composables/useMoney.js";
import { STATUS_META, fmtBizDay, dueText } from "../../utils/tracking.js";
import { businessDay } from "../../utils/phTime.js";
import {
  LINE_LABEL, PAY_LABEL, METHOD_LABEL, splitSummary, saleNoLabel, paymentNoLabel,
  getPrinterWidth, printPaymentRawBT, printPaymentSystem,
} from "../../utils/receipt.js";

const route = useRoute();
const auth = useAuthStore();
const id = route.params.id;
const today = businessDay();

const c = ref(null);
const ledger = ref([]);
const ledgerAcct = ref("");
const ledgerMore = ref(false);
const history = ref({ sales: [], payments: [] });
const loans = ref([]);
const products = ref([]);
const tab = ref("ledger");
const error = ref("");
const flash = ref("");

const KIND = {
  SALE_CREDIT: "Utang (benta)", PAYMENT: "Bayad", REFUND_TO_DEBT: "Refund → utang",
  DEPOSIT_IN: "Deposit (borrow)", DEPOSIT_REFUND: "Refund ng deposit", VOID: "Void", ADJUSTMENT: "Adjustment (admin)",
};
const fmt = (d) => new Date(d).toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
const fmtDay = (d) => new Date(d).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Manila" });
const daysAgo = (d) => Math.floor((Date.now() - new Date(d)) / 86400000);
const notify = (m) => { flash.value = m; setTimeout(() => { if (flash.value === m) flash.value = ""; }, 4000); };

async function loadCustomer() { c.value = (await api.get(`/customers/${id}`)).data; }
async function loadLedger(more = false) {
  const before = more && ledger.value.length ? ledger.value.at(-1).date : undefined;
  const rows = (await api.get(`/customers/${id}/ledger`, { params: { limit: 50, before, account: ledgerAcct.value || undefined } })).data;
  ledger.value = more ? [...ledger.value, ...rows] : rows;
  ledgerMore.value = rows.length === 50;
}
async function loadHistory() { history.value = (await api.get(`/customers/${id}/history`)).data; }
async function loadLoans() { loans.value = (await api.get(`/customers/${id}/loans`)).data; }
// Konsumo (huling 3 order) — hindi kritikal: kapag pumalya, itago lang ang card
const cons = ref(null);
// Hulugan ng customer (active + tapos)
const plans = ref([]);
async function loadPlans() {
  if (!auth.settings.enableInstallment) { plans.value = []; return; }
  try { plans.value = (await api.get("/installments", { params: { customer: id } })).data.rows.filter((p) => p.status !== "VOIDED"); } catch { plans.value = []; }
}
// ===== Due dates ng utang =====
const dueItems = ref([]);
async function loadDue() {
  try { dueItems.value = (await api.get("/customers/utang-due", { params: { customerId: id } })).data.items; } catch { dueItems.value = []; }
}
const dueGroups = computed(() => {
  const m = new Map();
  for (const i of dueItems.value) {
    const k = String(i.sale);
    if (!m.has(k)) m.set(k, { sale: i.sale, saleNo: i.saleNo, saleDay: i.saleDay, items: [] });
    m.get(k).items.push(i);
  }
  return [...m.values()];
});
const de = reactive({ open: false, group: null, rows: [], err: "", saving: false });
const deTotal = computed(() => (de.group ? Math.round(de.group.items.reduce((s, i) => s + i.amount * 100, 0)) / 100 : 0));
const deValidation = computed(() => (de.open && de.rows.length ? dueError(de.rows, deTotal.value, de.group?.saleDay) : ""));
function openDueEdit(g) {
  Object.assign(de, { open: true, group: g, err: "", saving: false, rows: g.items.map((i) => ({ dueDay: i.dueDay, amount: i.amount.toFixed(2) })) });
}
async function saveDueEdit() {
  de.err = ""; de.saving = true;
  try {
    await api.put(`/sales/${de.group.sale}/due-schedule`, { schedule: duePayload(de.rows) });
    de.open = false;
    notify(de.rows.length ? `Na-update ang due dates ng benta #${saleNoLabel(de.group.saleNo)}.` : `Tinanggal ang due dates ng benta #${saleNoLabel(de.group.saleNo)}.`);
    await loadDue();
  } catch (e) { de.err = errMsg(e); } finally { de.saving = false; }
}

async function loadConsumption() { try { cons.value = (await api.get(`/customers/${id}/consumption`)).data; } catch { cons.value = null; } }
// ---- Giveaways (Settings → enableGiveaways)
const gifts = ref([]);
const giveOpen = ref(false);
async function loadGifts() {
  if (!auth.settings.enableGiveaways) { gifts.value = []; return; }
  try { gifts.value = (await api.get("/giveaways", { params: { customer: route.params.id, status: "ALL" } })).data.rows; } catch { gifts.value = []; }
}
const giftsThisYear = computed(() => gifts.value.filter((g) => g.status === "ACTIVE" && g.year === new Date().getFullYear()));
function onGiven() { giveOpen.value = false; notify("Naitala ang giveaway."); loadGifts(); tab.value = "gifts"; }

// ===================== ADMIN: Deactivate / Delete / Merge =====================
const router = useRouter();
const blockersOf = (x) => {
  const why = [];
  if (x.balance) why.push(`utang ${formatPeso(x.balance)}`);
  if (x.depositHeld) why.push(`deposit ${formatPeso(x.depositHeld)}`);
  const held = (x.cylindersHeld || []).reduce((t, g) => t + (g.qty || 0), 0);
  if (held) why.push(`${held} hawak na tangke`);
  return why;
};
async function toggleActive() {
  const on = !c.value.active;
  if (!on && !confirm(`I-deactivate si ${c.value.name}? Mawawala siya sa paghahanap sa POS, tracking, follow-up at listahan, pero buo pa rin ang record niya. Puwede siyang i-activate ulit.`)) return;
  try {
    await api.patch(`/customers/${id}`, { active: on });
    notify(on ? "Active na ulit ang customer." : "Na-deactivate ang customer.");
    await loadCustomer();
  } catch (e) { error.value = errMsg(e); }
}
const del = reactive({ open: false, confirmName: "", busy: false, err: "" });
async function submitDelete() {
  del.err = ""; del.busy = true;
  try {
    const { data } = await api.delete(`/customers/${id}`, { data: { confirmName: del.confirmName } });
    del.open = false;
    router.replace({ path: "/customers", query: { flash: `Nabura ang customer. ${data.kept.sales} benta at ${data.kept.payments} bayad ang naiwan sa reports bilang "Binurang customer".` } });
  } catch (e) { del.err = errMsg(e); } finally { del.busy = false; }
}
const mg = reactive({ open: false, q: "", results: [], pick: null, busy: false, err: "" });
let mgTimer = null;
function openMerge() { Object.assign(mg, { open: true, q: "", results: [], pick: null, busy: false, err: "" }); }
function mgSearch() {
  clearTimeout(mgTimer);
  mgTimer = setTimeout(async () => {
    if (mg.q.trim().length < 2) { mg.results = []; return; }
    try { mg.results = (await api.get("/customers/search", { params: { q: mg.q } })).data.filter((x) => x._id !== id); } catch { mg.results = []; }
  }, 250);
}
async function mgChoose(x) {
  try { mg.pick = (await api.get(`/customers/${x._id}`)).data; } catch (e) { mg.err = errMsg(e); }
}
async function submitMerge() {
  mg.err = ""; mg.busy = true;
  try {
    const { data } = await api.post(`/customers/${id}/merge`, { fromId: mg.pick._id });
    mg.open = false;
    const m = data.moved;
    notify(`Naisama si ${data.merged.name}: ${m.sales} benta, ${m.payments} bayad, ${m.loans} hiniram, ${m.plans} hulugan.`);
    await reloadAll();
  } catch (e) { mg.err = errMsg(e); } finally { mg.busy = false; }
}

async function reloadAll() {
  error.value = "";
  try {
    await Promise.all([loadCustomer(), loadLedger(), loadHistory(), loadLoans(), loadConsumption(), loadPlans(), loadDue(), loadGifts(), loadDiscounts()]);
  } catch (e) {
    error.value = errMsg(e);
  }
}

// ===================== Discount kada tangke =====================
const discRows = computed(() => (c.value?.priceDiscounts || []).filter((d) => d.amount > 0).map((d) => ({ ...d, p: products.value.find((x) => x._id === String(d.product)) })));
const discHist = ref([]);
const discHistOpen = ref(false);
// Hindi kritikal: kapag pumalya, tuloy pa rin ang page
async function loadDiscounts() {
  try {
    const [h, p] = await Promise.all([api.get(`/customers/${id}/discount-history`), products.value.length ? null : api.get("/products")]);
    discHist.value = h.data;
    if (p) products.value = p.data;
  } catch { /* itago lang */ }
}
const discLabel = (d) => (d.p ? `${d.p.brand} ${d.p.size}` : discHist.value.find((h) => String(h.product) === String(d.product))?.label || "Tangke");

// ===================== Edit =====================
const editOpen = ref(false);
const editErr = ref("");
const edit = reactive({ name: "", contactNumber: "", address: "", notes: "", customerType: "", active: true, latitude: null, longitude: null, discounts: {} });
function openEdit() {
  Object.assign(edit, {
    name: c.value.name, contactNumber: c.value.contactNumber, address: c.value.address, notes: c.value.notes || "", customerType: c.value.customerType || "", active: c.value.active,
    latitude: c.value.latitude ?? null, longitude: c.value.longitude ?? null, discounts: discountForm(c.value.priceDiscounts),
  });
  editErr.value = "";
  editOpen.value = true;
}
async function saveEdit() {
  editErr.value = "";
  try {
    const { latitude, longitude, discounts, ...profile } = edit;
    await api.patch(`/customers/${id}`, { ...profile, priceDiscounts: discountPayload(discounts, c.value.priceDiscounts) });
    // Pin sa mapa (Delivery Map) — hiwalay na endpoint; isinesave lang kapag nagbago
    if (latitude !== (c.value.latitude ?? null) || longitude !== (c.value.longitude ?? null)) {
      await api.put(`/customers/${id}/location`, { latitude, longitude });
    }
    editOpen.value = false;
    await Promise.all([loadCustomer(), loadDiscounts()]);
  } catch (e) { editErr.value = errMsg(e); }
}

// ===================== Payment =====================
const payOpen = ref(false);
const payErr = ref("");
const payBusy = ref(false);
const pay = reactive({ clientId: "", method: "CASH", refNo: "", tendered: "", notes: "" });
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
function openPay() {
  Object.assign(pay, { clientId: newId(), method: "CASH", refNo: "", tendered: "", notes: "" });
  payErr.value = "";
  payOpen.value = true;
}
const cents = (v) => Math.round(Number(v || 0) * 100);
const payApplied = computed(() => Math.min(cents(pay.tendered), cents(c.value?.balance)) / 100);
const paySukli = computed(() => Math.max(0, cents(pay.tendered) - cents(c.value?.balance)) / 100);
const payReceipt = ref(null);
async function submitPay() {
  payErr.value = "";
  payBusy.value = true;
  try {
    const { data } = await api.post(`/customers/${id}/payments`, { ...pay, tendered: Number(pay.tendered) });
    payOpen.value = false;
    payReceipt.value = data;
    await reloadAll();
  } catch (e) { payErr.value = errMsg(e, "Hindi ma-save ang bayad."); } finally { payBusy.value = false; }
}
const printWidth = ref(getPrinterWidth());

// Void ng bayad
const voidPay = ref(null);
const voidReason = ref("");
const voidErr = ref("");
const canVoidPay = (p) => p.status === "ACTIVE" && (auth.isAdmin || p.businessDay === today);
async function doVoidPay() {
  voidErr.value = "";
  try {
    await api.post(`/payments/${voidPay.value._id}/void`, { reason: voidReason.value });
    notify(`Na-void ang bayad ${paymentNoLabel(voidPay.value.paymentNo)}.`);
    voidPay.value = null;
    await reloadAll();
  } catch (e) { voidErr.value = errMsg(e); }
}

// Benta (resibo)
const saleOpen = ref(null);
const billOpen = ref(false); // print na "Singil sa utang"

// ===================== ADMIN: opening utang / opening loans =====================
const adjOpen = ref(false);
const adjErr = ref("");
const adj = reactive({ amount: "", note: "Utang mula sa kuwaderno (bago ang system)" });
async function submitAdj() {
  adjErr.value = "";
  try {
    await api.post(`/customers/${id}/adjust-balance`, { amount: Number(adj.amount), note: adj.note });
    adjOpen.value = false;
    notify("Na-update ang utang.");
    await reloadAll();
  } catch (e) { adjErr.value = errMsg(e); }
}
const olOpen = ref(false);
const olErr = ref("");
const ol = reactive({ productId: "", qty: 1, depositPaid: "", note: "Hiniram bago ang system" });
// ADMIN: i-edit ang deposit ng hawak na tangke
const depEdit = ref(null);
const depPicked = ref(new Set());
function depToggle(lid) { const s = new Set(depPicked.value); s.has(lid) ? s.delete(lid) : s.add(lid); depPicked.value = s; }
const depPickedRows = computed(() => loans.value.filter((l) => depPicked.value.has(l._id)));
async function onDepSaved(r) {
  depEdit.value = null;
  depPicked.value = new Set();
  notify(`Na-update ang deposit ng ${r.updated} tangke.`);
  await reloadAll();
}
// ADMIN: i-edit ang DAMI ng hawak na tangke (pagtatama ng rekord)
const lq = reactive({ open: false, productId: "", qty: 0, depositPaid: "", note: "", busy: false, err: "" });
const loanGroups = computed(() => {
  const m = new Map();
  for (const l of loans.value) {
    const g = m.get(l.product) || { productId: l.product, name: `${l.brand} ${l.size}`, qty: 0 };
    g.qty++;
    m.set(l.product, g);
  }
  return [...m.values()];
});
const lqCurrent = computed(() => loans.value.filter((l) => l.product === lq.productId));
const lqDiff = computed(() => (lq.qty === "" || lq.qty == null ? 0 : Number(lq.qty) - lqCurrent.value.length));
// Parehong patakaran ng API: ₱0 na deposit muna, tapos pinakabago
const lqRemoved = computed(() => lqDiff.value >= 0 ? [] : [...lqCurrent.value]
  .sort((a, b) => (a.depositPaid > 0) - (b.depositPaid > 0) || new Date(b.borrowedAt) - new Date(a.borrowedAt))
  .slice(0, -lqDiff.value));
const lqLostDeposit = computed(() => lqRemoved.value.reduce((t, l) => t + l.depositPaid, 0));
async function openLoanQty(g) {
  if (!products.value.length) products.value = (await api.get("/products")).data;
  Object.assign(lq, { open: true, productId: g?.productId || "", qty: g?.qty ?? 0, depositPaid: "", note: "", busy: false, err: "" });
}
function onLqProduct() { lq.qty = lqCurrent.value.length; }
async function submitLoanQty() {
  lq.err = ""; lq.busy = true;
  try {
    const { data } = await api.post(`/customers/${id}/loans/qty`, {
      productId: lq.productId, qty: Number(lq.qty), note: lq.note, depositPaid: Number(lq.depositPaid || 0),
    });
    lq.open = false;
    notify(`Na-update ang hawak na ${data.product}: ${data.from} → ${data.to}.`);
    await reloadAll();
  } catch (e) { lq.err = errMsg(e); } finally { lq.busy = false; }
}
async function openOpeningLoan() {
  olErr.value = "";
  if (!products.value.length) products.value = (await api.get("/products")).data;
  Object.assign(ol, { productId: "", qty: 1, depositPaid: "", note: "Hiniram bago ang system" });
  olOpen.value = true;
}
function onOlProduct() {
  const p = products.value.find((x) => x._id === ol.productId);
  if (p && ol.depositPaid === "") ol.depositPaid = p.depositAmount;
}
async function submitOpeningLoan() {
  olErr.value = "";
  try {
    await api.post(`/customers/${id}/opening-loans`, { ...ol, qty: Number(ol.qty), depositPaid: Number(ol.depositPaid || 0) });
    olOpen.value = false;
    notify("Naidagdag ang hawak na cylinder.");
    await reloadAll();
  } catch (e) { olErr.value = errMsg(e); }
}

// ===================== ADMIN: opening na hulugan (galing sa kuwaderno) =====================
const oiOpen = ref(false);
const oiErr = ref("");
const oiSaving = ref(false);
const oi = reactive({ productId: "", totalPrice: "", paidBefore: "", monthsLeft: "", nextDueDay: "", note: "" });
const oiProducts = computed(() => products.value.filter((p) => p.kind !== "ACCESSORY"));
// Petsa ngayon + 1 buwan (PH business day)
const nextMonthDay = () => {
  const [y, m, d] = businessDay(new Date()).split("-").map(Number);
  const t = new Date(Date.UTC(y, m, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  t.setUTCDate(Math.min(d, last));
  return t.toISOString().slice(0, 10);
};
const oiRemaining = computed(() => Math.max(0, Math.round(((Number(oi.totalPrice) || 0) - (Number(oi.paidBefore) || 0)) * 100) / 100));
const oiMonthly = computed(() => (Number(oi.monthsLeft) >= 1 ? Math.floor((oiRemaining.value * 100) / Number(oi.monthsLeft)) / 100 : 0));
const oiValid = computed(() => oi.productId && Number(oi.totalPrice) > 0 && oiRemaining.value > 0 && Number(oi.monthsLeft) >= 1 && Number(oi.monthsLeft) <= 24 && /^\d{4}-\d{2}-\d{2}$/.test(oi.nextDueDay));
async function openOpeningInstallment() {
  oiErr.value = "";
  if (!products.value.length) products.value = (await api.get("/products")).data;
  Object.assign(oi, { productId: "", totalPrice: "", paidBefore: "", monthsLeft: "", nextDueDay: nextMonthDay(), note: "" });
  oiOpen.value = true;
}
function onOiProduct() {
  const p = products.value.find((x) => x._id === oi.productId);
  // mungkahi: presyo ng tangke = New Set − Refill (puwedeng palitan)
  if (p && oi.totalPrice === "" && p.newSetPrice > 0) oi.totalPrice = Math.max(0, Math.round((p.newSetPrice - p.refillPrice) * 100) / 100) || "";
}
async function submitOpeningInstallment() {
  oiErr.value = "";
  oiSaving.value = true;
  try {
    const { data } = await api.post(`/customers/${id}/opening-installment`, {
      productId: oi.productId, totalPrice: Number(oi.totalPrice), paidBefore: Number(oi.paidBefore || 0),
      monthsLeft: Number(oi.monthsLeft), nextDueDay: oi.nextDueDay, note: oi.note,
    });
    oiOpen.value = false;
    notify(`Naidagdag ang hulugan #${data.planNo}.`);
    await reloadAll();
  } catch (e) { oiErr.value = errMsg(e); } finally { oiSaving.value = false; }
}

const heldGroups = computed(() => c.value?.cylindersHeld || []);
onMounted(reloadAll);
</script>

<template>
  <div>
    <router-link to="/customers" class="small text-decoration-none"><i class="bi bi-arrow-left me-1"></i>Customers</router-link>
    <div v-if="error" class="alert alert-danger py-2 small mt-2">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small mt-2">{{ flash }}</div>

    <template v-if="c">
      <div class="d-flex flex-wrap align-items-start justify-content-between gap-2 my-2">
        <div>
          <h5 class="fw-bold mb-0">{{ c.name }} <span v-if="c.customerType" class="badge text-bg-info-subtle text-info-emphasis border border-info-subtle">{{ c.customerType }}</span> <span v-if="!c.active" class="badge text-bg-secondary">Inactive</span></h5>
          <div class="small text-muted">
            <i class="bi bi-telephone me-1"></i>{{ c.contactNumber || "—" }}
            <span class="ms-2"><i class="bi bi-geo-alt me-1"></i>{{ c.address || "—" }}</span>
            <a v-if="c.latitude !== null && c.latitude !== undefined" class="ms-2 text-decoration-none" :href="`https://www.google.com/maps/dir/?api=1&destination=${c.latitude},${c.longitude}`" target="_blank" rel="noopener"><i class="bi bi-pin-map-fill me-1 text-danger"></i>Direksyon</a>
            <span v-else class="ms-2 text-muted"><i class="bi bi-pin-map me-1"></i>Walang pin</span>
          </div>
          <div v-if="c.notes" class="small text-muted"><i class="bi bi-sticky me-1"></i>{{ c.notes }}</div>
        </div>
        <div class="d-flex flex-wrap gap-2">
          <button v-if="auth.settings.enableGiveaways" class="btn btn-outline-success btn-sm" @click="giveOpen = true"><i class="bi bi-gift me-1"></i>Giveaway</button>
          <button class="btn btn-outline-secondary btn-sm" @click="openEdit"><i class="bi bi-pencil me-1"></i>Edit</button>
          <div v-if="auth.isAdmin" class="dropdown">
            <button class="btn btn-outline-warning btn-sm dropdown-toggle" data-bs-toggle="dropdown">Admin</button>
            <ul class="dropdown-menu dropdown-menu-end small">
              <li><button class="dropdown-item" @click="adjOpen = true; adjErr = ''">Opening / adjust ng utang</button></li>
              <li><button class="dropdown-item" @click="openOpeningLoan">Opening na hawak na cylinder</button></li>
              <li><button class="dropdown-item" @click="openLoanQty()">I-edit ang dami ng hawak na tangke</button></li>
              <li><hr class="dropdown-divider" /></li>
              <li><button class="dropdown-item" @click="openMerge"><i class="bi bi-intersect me-1"></i>I-merge ang doble dito…</button></li>
              <li><button class="dropdown-item" @click="toggleActive"><i :class="['bi me-1', c.active ? 'bi-person-dash' : 'bi-person-check']"></i>{{ c.active ? "I-deactivate" : "I-activate ulit" }}</button></li>
              <li><button class="dropdown-item text-danger" @click="Object.assign(del, { open: true, confirmName: '', err: '' })"><i class="bi bi-trash me-1"></i>I-delete ang customer…</button></li>
              <li v-if="auth.settings.enableInstallment"><button class="dropdown-item" @click="openOpeningInstallment">Opening na hulugan</button></li>
            </ul>
          </div>
        </div>
      </div>

      <div class="row g-2 mb-3">
        <div class="col-12 col-md-4">
          <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
            <small class="text-muted fw-semibold">Utang</small>
            <div class="fs-4 fw-bold" :class="c.balance > 0 ? 'text-danger' : 'text-success'">{{ formatPeso(c.balance) }}</div>
            <button class="btn btn-success btn-sm fw-semibold mt-1" :disabled="!(c.balance > 0)" @click="openPay">
              <i class="bi bi-cash-coin me-1"></i>Tanggap ng Bayad
            </button>
            <button v-if="c.balance > 0" class="btn btn-outline-primary btn-sm mt-1 ms-1" title="Listahan ng lahat ng hindi pa bayad" @click="billOpen = true"><i class="bi bi-printer me-1"></i>Singil sa utang</button>
          </div></div>
        </div>
        <div class="col-6 col-md-4">
          <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
            <small class="text-muted fw-semibold">Deposit na hawak namin</small>
            <div class="fs-5 fw-bold text-info-emphasis">{{ formatPeso(c.depositHeld) }}</div>
            <small class="text-muted">Ire-refund pagbalik ng cylinder (sa POS → Return)</small>
          </div></div>
        </div>
        <div class="col-6 col-md-4">
          <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
            <small class="text-muted fw-semibold">Hawak na cylinders</small>
            <div v-if="!heldGroups.length" class="small text-muted">Wala</div>
            <div v-for="h in heldGroups" :key="String(h.product)" class="small"><strong>{{ h.qty }}×</strong> {{ h.brand }} {{ h.size }}</div>
          </div></div>
        </div>
      </div>

      <div class="card border-0 shadow-sm mb-3">
        <div class="card-body py-2">
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <h6 class="fw-bold mb-0 small"><i class="bi bi-tags me-1 text-primary"></i>Discount kada tangke</h6>
            <span>
              <button type="button" class="btn btn-link btn-sm p-0 me-3" @click="openEdit"><i class="bi bi-pencil me-1"></i>I-edit</button>
              <button v-if="discHist.length" type="button" class="btn btn-link btn-sm p-0" :aria-expanded="discHistOpen" @click="discHistOpen = !discHistOpen"><i class="bi bi-clock-history me-1"></i>{{ discHistOpen ? "Itago ang history" : `History (${discHist.length})` }}</button>
            </span>
          </div>
          <div v-if="!discRows.length" class="small text-muted">Walang naka-set na discount.</div>
          <div v-else class="d-flex flex-wrap gap-2 mt-1">
            <span v-for="d in discRows" :key="String(d.product)" class="badge text-bg-success-subtle text-success-emphasis border border-success-subtle fw-semibold">
              {{ discLabel(d) }}: −{{ formatPeso(d.amount) }}
            </span>
          </div>
          <div v-if="discHistOpen" class="table-responsive mt-2">
            <table class="table table-sm small mb-0 align-middle">
              <thead class="table-light"><tr><th>Petsa at oras</th><th>Tangke</th><th class="text-end">Dati</th><th class="text-end">Bago</th><th>Saan binago</th><th>Nino</th></tr></thead>
              <tbody>
                <tr v-for="h in discHist" :key="h._id">
                  <td class="text-nowrap">{{ fmt(h.at) }}</td>
                  <td>{{ h.label }}</td>
                  <td class="text-end">{{ h.from === null ? "—" : formatPeso(h.from) }}</td>
                  <td class="text-end fw-semibold">{{ formatPeso(h.to) }}</td>
                  <td>{{ DISCOUNT_SOURCE[h.source] }}<template v-if="h.saleNo"> · Benta {{ saleNoLabel(h.saleNo) }}</template></td>
                  <td>{{ h.byName }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div v-if="dueGroups.length" class="card border-0 shadow-sm mb-3">
        <div class="card-body py-2">
          <h6 class="fw-bold mb-1 small"><i class="bi bi-calendar2-week me-1 text-primary"></i>Due dates ng utang</h6>
          <div v-for="g in dueGroups" :key="g.sale" class="border-top py-1 small">
            <div class="d-flex justify-content-between align-items-center gap-2">
              <span class="fw-semibold">Benta {{ saleNoLabel(g.saleNo) }} <span class="text-muted fw-normal">· {{ fmtDueDay(g.saleDay) }}</span></span>
              <button v-if="auth.isAdmin" type="button" class="btn btn-link btn-sm p-0" @click="openDueEdit(g)"><i class="bi bi-pencil me-1"></i>I-edit</button>
            </div>
            <div v-for="i in g.items" :key="i.index" class="d-flex flex-wrap justify-content-between align-items-center gap-2 ps-2">
              <span>#{{ i.index }} · {{ fmtDueDay(i.dueDay) }} <span v-if="dueWhen(i)" class="text-muted">({{ dueWhen(i) }})</span></span>
              <span>
                <span class="me-2">{{ formatPeso(i.remaining) }}<span v-if="i.paid > 0 && i.remaining > 0" class="text-muted"> / {{ formatPeso(i.amount) }}</span></span>
                <span class="badge" :class="DUE_STATUS[i.status].cls">{{ DUE_STATUS[i.status].label }}</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div v-if="plans.length" class="card border-0 shadow-sm mb-3">
        <div class="card-body py-2">
          <h6 class="fw-bold mb-1 small"><i class="bi bi-calendar2-check me-1 text-primary"></i>Hulugang tangke</h6>
          <div v-for="p in plans" :key="p._id" class="d-flex flex-wrap justify-content-between align-items-center gap-2 small border-top py-1">
            <span><strong>#{{ p.planNo }}</strong> <span v-if="p.source === 'OPENING'" class="badge text-bg-light border">Opening</span> {{ p.brand }} {{ p.size }} · {{ formatPeso(p.amountPaid) }} / {{ formatPeso(p.totalPrice) }} ({{ p.state.paidCount }}/{{ p.months }} hulog)</span>
            <span>
              <span v-if="p.state.next" class="me-2">Susunod: {{ formatPeso(p.state.next.left) }} · {{ fmtBizDay(p.state.next.dueDay, true) }} ({{ dueText(p.state.next.daysLeft) }})</span>
              <span class="badge" :class="{ OVERDUE: 'text-bg-danger', DUE: 'text-bg-warning', ON_TRACK: 'text-bg-success', COMPLETED: 'text-bg-primary', CANCELLED: 'text-bg-dark' }[p.state.flag]">
                {{ { OVERDUE: `Overdue ${formatPeso(p.state.overdue)}`, DUE: "Malapit na", ON_TRACK: "On track", COMPLETED: "Bayad na", CANCELLED: "Binawi" }[p.state.flag] }}
              </span>
              <router-link :to="{ path: '/installments', query: { flag: p.status === 'ACTIVE' ? 'ACTIVE' : '' } }" class="ms-2">Buksan</router-link>
            </span>
          </div>
        </div>
      </div>

      <div v-if="cons" class="card border-0 shadow-sm mb-3">
        <div class="card-body py-2">
          <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
            <h6 class="fw-bold mb-0 small"><i class="bi bi-graph-up-arrow me-1 text-primary"></i>Konsumo <span class="text-muted fw-normal">(huling {{ cons.ordersUsed }} order)</span></h6>
            <span class="badge" :class="STATUS_META[cons.status].cls">{{ STATUS_META[cons.status].label }}</span>
          </div>
          <div class="row g-2 mt-1 small">
            <div class="col-6 col-md-3"><div class="text-muted">Umoorder kada</div><div class="fw-bold">{{ cons.avgGapDays !== null ? `~${cons.avgGapDays} araw` : "—" }}</div></div>
            <div class="col-6 col-md-3"><div class="text-muted">Tangke kada order</div><div class="fw-bold">{{ cons.avgTanks ?? "—" }}</div></div>
            <div class="col-6 col-md-3"><div class="text-muted">Konsumo</div><div class="fw-bold">{{ cons.daysPerTank !== null ? `1 tangke / ${cons.daysPerTank} araw` : "—" }}</div></div>
            <div class="col-6 col-md-3"><div class="text-muted">Susunod na order</div>
              <div class="fw-bold" :class="{ 'text-danger': cons.daysLeft < 0 }">{{ cons.expectedDay ? `${fmtBizDay(cons.expectedDay, true)} (${dueText(cons.daysLeft)})` : "—" }}</div>
            </div>
          </div>
          <div v-if="cons.orders.length" class="small text-muted mt-1">
            Mga order: <span v-for="(o, i) in cons.orders" :key="o.day">{{ fmtBizDay(o.day, true) }} ({{ o.tanks }} tangke)<span v-if="i < cons.orders.length - 1"> · </span></span>
            <span v-if="cons.estimate"> — tantiya pa lang (kailangan ng 3 order)</span>
          </div>
        </div>
      </div>

      <ul class="nav nav-tabs small mb-0">
        <li v-for="t in [['ledger', 'Ledger'], ['sales', 'Mga Benta'], ['payments', 'Mga Bayad'], ['loans', 'Hiniram'], ...(auth.settings.enableGiveaways ? [['gifts', 'Giveaways']] : [])]" :key="t[0]" class="nav-item">
          <button class="nav-link" :class="{ active: tab === t[0] }" @click="tab = t[0]">{{ t[1] }}<span v-if="t[0] === 'gifts' && giftsThisYear.length" class="badge text-bg-success ms-1">{{ giftsThisYear.length }}</span></button>
        </li>
      </ul>
      <div class="card border-0 shadow-sm border-top-0 rounded-top-0">
        <div class="card-body p-0">
          <!-- Ledger -->
          <template v-if="tab === 'ledger'">
            <div class="p-2 border-bottom">
              <select v-model="ledgerAcct" class="form-select form-select-sm" style="width: auto;" @change="loadLedger()">
                <option value="">Utang at deposit</option>
                <option value="BALANCE">Utang lang</option>
                <option value="DEPOSIT">Deposit lang</option>
              </select>
            </div>
            <div v-if="!ledger.length" class="text-center text-muted small py-4">Wala pang galaw.</div>
            <div v-else class="table-responsive">
              <table class="table table-sm align-middle mb-0 small">
                <thead class="table-light"><tr><th>Kailan</th><th>Uri</th><th></th><th class="text-end">Halaga</th><th class="text-end">Balanse</th><th>Note</th></tr></thead>
                <tbody>
                  <tr v-for="e in ledger" :key="e._id">
                    <td class="text-nowrap">{{ fmt(e.date) }}</td>
                    <td>{{ KIND[e.kind] || e.kind }}</td>
                    <td><span class="badge" :class="e.account === 'BALANCE' ? 'text-bg-danger-subtle text-danger-emphasis' : 'text-bg-info-subtle text-info-emphasis'">{{ e.account === "BALANCE" ? "Utang" : "Deposit" }}</span></td>
                    <td class="text-end text-nowrap" :class="e.amount > 0 ? 'text-danger' : 'text-success'">{{ e.amount > 0 ? "+" : "−" }}{{ formatPeso(Math.abs(e.amount)) }}</td>
                    <td class="text-end text-nowrap fw-semibold">{{ formatPeso(e.balanceAfter) }}</td>
                    <td class="text-muted">{{ e.note }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div v-if="ledgerMore" class="text-center p-2"><button class="btn btn-link btn-sm" @click="loadLedger(true)">Mas marami pa…</button></div>
          </template>

          <!-- Sales -->
          <template v-if="tab === 'sales'">
            <div v-if="!history.sales.length" class="text-center text-muted small py-4">Wala pang benta.</div>
            <div v-else class="table-responsive">
              <table class="table table-sm table-hover align-middle mb-0 small">
                <thead class="table-light"><tr><th>#</th><th>Kailan</th><th>Uri</th><th class="text-end">Kabuuan</th><th>Bayad</th></tr></thead>
                <tbody>
                  <tr v-for="s in history.sales" :key="s._id" role="button" :class="{ 'opacity-50 text-decoration-line-through': s.status === 'VOIDED' }" @click="saleOpen = s">
                    <td>{{ saleNoLabel(s.saleNo) }}</td>
                    <td class="text-nowrap">{{ fmt(s.saleDate) }}</td>
                    <td><span v-for="t in [...new Set(s.lines.map((l) => l.lineType))]" :key="t" class="badge text-bg-light border me-1">{{ LINE_LABEL[t] }}</span></td>
                    <td class="text-end">{{ formatPeso(s.chargesTotal) }}</td>
                    <td><span v-if="s.status === 'VOIDED'" class="badge text-bg-danger">VOIDED</span><span v-else class="badge" :class="s.paymentStatus === 'PAID' ? 'text-bg-success' : 'text-bg-warning'">{{ PAY_LABEL[s.paymentStatus] }}</span><div v-if="s.status !== 'VOIDED' && splitSummary(s)" class="text-muted" style="font-size: 0.7rem;">{{ splitSummary(s) }}</div></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>

          <!-- Payments -->
          <template v-if="tab === 'payments'">
            <div v-if="!history.payments.length" class="text-center text-muted small py-4">Wala pang bayad.</div>
            <div v-else class="table-responsive">
              <table class="table table-sm align-middle mb-0 small">
                <thead class="table-light"><tr><th>#</th><th>Kailan</th><th>Paraan</th><th class="text-end">Ibinawas</th><th class="text-end">Sukli</th><th>Cashier</th><th></th></tr></thead>
                <tbody>
                  <tr v-for="p in history.payments" :key="p._id" :class="{ 'opacity-50': p.status === 'VOIDED' }">
                    <td class="text-nowrap">{{ paymentNoLabel(p.paymentNo) }}</td>
                    <td class="text-nowrap">{{ fmt(p.date) }}</td>
                    <td>{{ METHOD_LABEL[p.method] }} <span class="text-muted">{{ p.refNo }}</span></td>
                    <td class="text-end fw-semibold" :class="{ 'text-decoration-line-through': p.status === 'VOIDED' }">{{ formatPeso(p.amount) }}</td>
                    <td class="text-end">{{ formatPeso(p.change) }}</td>
                    <td>{{ p.createdByName }}</td>
                    <td class="text-end text-nowrap">
                      <span v-if="p.status === 'VOIDED'" class="badge text-bg-danger" :title="`${p.voidedByName}: ${p.voidReason}`">VOIDED</span>
                      <button v-else class="btn btn-sm btn-outline-secondary me-1" title="Print" @click="payReceipt = p"><i class="bi bi-printer"></i></button>
                      <button v-if="canVoidPay(p)" class="btn btn-sm btn-outline-danger" title="Void" @click="voidPay = p; voidReason = ''; voidErr = ''"><i class="bi bi-x-octagon"></i></button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>

          <!-- Giveaways -->
          <template v-if="tab === 'gifts'">
            <div v-if="!gifts.length" class="text-center text-muted small py-4">Wala pang natanggap na giveaway.</div>
            <div v-else class="table-responsive">
              <table class="table table-sm align-middle mb-0 small">
                <thead class="table-light"><tr><th>Petsa</th><th>Item</th><th class="text-end">Dami</th><th>Note</th><th>Nagtala</th></tr></thead>
                <tbody>
                  <tr v-for="g in gifts" :key="g._id" :class="{ 'text-decoration-line-through text-muted': g.status === 'VOIDED' }">
                    <td class="text-nowrap">{{ fmtBizDay(g.day, true) }}</td>
                    <td>{{ g.itemName }}</td>
                    <td class="text-end">{{ g.qty }}</td>
                    <td class="text-muted">{{ g.note }}<template v-if="g.saleNo"> <span class="badge text-bg-light border">Benta #{{ String(g.saleNo).padStart(6, "0") }}</span></template><template v-if="g.status === 'VOIDED'"> · Void: {{ g.voidReason }}</template></td>
                    <td class="text-muted">{{ g.byName }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>

          <!-- Loans -->
          <template v-if="tab === 'loans'">
            <div v-if="auth.isAdmin && loans.length" class="d-flex flex-wrap align-items-center gap-2 mb-2 small">
              <span class="text-muted">Hawak:</span>
              <span v-for="g in loanGroups" :key="g.productId" class="border rounded-pill ps-2 pe-1 py-1 d-inline-flex align-items-center gap-1">
                <strong>{{ g.qty }}×</strong> {{ g.name }}
                <button class="btn btn-sm btn-link py-0 px-1" :aria-label="`I-edit ang dami ng ${g.name}`" title="I-edit ang dami" @click="openLoanQty(g)"><i class="bi bi-pencil-square"></i> Dami</button>
              </span>
            </div>
            <div v-if="!loans.length" class="text-center text-muted small py-4">Walang hiniram na cylinder.</div>
            <div v-else class="table-responsive">
              <div v-if="auth.isAdmin" class="d-flex flex-wrap gap-2 mb-2">
                <button class="btn btn-outline-secondary btn-sm" @click="depPicked = new Set(loans.filter((l) => !l.depositPaid).map((l) => l._id))"><i class="bi bi-check2-square me-1"></i>Piliin ang walang deposit (₱0)</button>
                <button class="btn btn-primary btn-sm" :disabled="!depPickedRows.length" @click="depEdit = depPickedRows">
                  <i class="bi bi-pencil-square me-1"></i>I-edit ang deposit<span v-if="depPickedRows.length"> ({{ depPickedRows.length }})</span>
                </button>
              </div>
              <table class="table table-sm align-middle mb-0 small">
                <thead class="table-light"><tr><th v-if="auth.isAdmin" style="width: 2rem;"></th><th>Cylinder</th><th>Mula</th><th class="text-end">Araw</th><th class="text-end">Deposit na ibinayad</th><th>Pinagmulan</th><th v-if="auth.isAdmin"></th></tr></thead>
                <tbody>
                  <tr v-for="l in loans" :key="l._id" :class="{ 'table-primary': depPicked.has(l._id) }">
                    <td v-if="auth.isAdmin"><input type="checkbox" class="form-check-input" :checked="depPicked.has(l._id)" :aria-label="`Piliin ${l.brand} ${l.size}`" @change="depToggle(l._id)" /></td>
                    <td>{{ l.brand }} {{ l.size }}</td>
                    <td class="text-nowrap">{{ fmtDay(l.borrowedAt) }}</td>
                    <td class="text-end">{{ daysAgo(l.borrowedAt) }}</td>
                    <td class="text-end fw-semibold" :class="{ 'text-danger': !l.depositPaid }">{{ formatPeso(l.depositPaid) }}</td>
                    <td><span class="badge text-bg-light border">{{ l.source === "OPENING" ? "Opening" : l.source === "ADJUST" ? "Edit" : "POS" }}</span> <span class="text-muted">{{ l.note }}</span>
                      <span v-if="l.depositEdits?.length" class="badge text-bg-warning-subtle text-warning-emphasis border" :title="l.depositEdits.map((e) => `${new Date(e.at).toLocaleDateString('en-PH')} ${e.byName}: ${formatPeso(e.from)} → ${formatPeso(e.to)} ${e.note}`).join('\n')">na-edit</span></td>
                    <td v-if="auth.isAdmin" class="text-end"><button class="btn btn-link btn-sm p-0" title="I-edit ang deposit" aria-label="I-edit ang deposit" @click="depEdit = [l]"><i class="bi bi-pencil"></i></button></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>
        </div>
      </div>
    </template>
    <div v-else-if="!error" class="text-center text-muted py-5"><span class="spinner-border"></span></div>

    <!-- ===== Edit ===== -->
    <AppModal v-if="editOpen" title="Edit Customer" icon="bi-pencil" @close="editOpen = false">
      <div v-if="editErr" class="alert alert-danger py-2 small">{{ editErr }}</div>
      <label class="form-label small fw-semibold">Pangalan</label>
      <input v-model="edit.name" type="text" maxlength="100" class="form-control form-control-sm mb-2" />
      <label class="form-label small fw-semibold">Contact number</label>
      <input v-model="edit.contactNumber" type="tel" maxlength="30" class="form-control form-control-sm mb-2" />
      <label class="form-label small fw-semibold">Address</label>
      <input v-model="edit.address" type="text" maxlength="200" class="form-control form-control-sm mb-2" />
      <label class="form-label small fw-semibold">Notes</label>
      <input v-model="edit.notes" type="text" maxlength="300" class="form-control form-control-sm mb-2" />
      <label class="form-label small fw-semibold">Uri ng customer</label>
      <select v-model="edit.customerType" class="form-select form-select-sm mb-2">
        <option value="">— Walang uri —</option>
        <option v-for="t in auth.settings.customerTypes || []" :key="t" :value="t">{{ t }}</option>
      </select>
      <CustomerDiscountFields v-model="edit.discounts" />
      <CustomerPinMap v-model:latitude="edit.latitude" v-model:longitude="edit.longitude" class="mb-3" />
      <div class="form-check form-switch">
        <input id="cActive" v-model="edit.active" class="form-check-input" type="checkbox" />
        <label class="form-check-label small" for="cActive">Active</label>
      </div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="editOpen = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" @click="saveEdit">Save</button>
      </template>
    </AppModal>

    <!-- ===== Bayad ===== -->
    <AppModal v-if="payOpen" title="Tanggap ng Bayad" icon="bi-cash-coin" @close="payOpen = false">
      <div v-if="payErr" class="alert alert-danger py-2 small">{{ payErr }}</div>
      <div class="d-flex justify-content-between small mb-2"><span>Utang ngayon</span><strong class="text-danger">{{ formatPeso(c.balance) }}</strong></div>
      <div class="btn-group btn-group-sm w-100 mb-2">
        <button v-for="m in ['CASH', 'GCASH', 'BANK']" :key="m" class="btn" :class="pay.method === m ? 'btn-primary' : 'btn-outline-primary'" @click="pay.method = m">{{ METHOD_LABEL[m] }}</button>
      </div>
      <div v-if="pay.method !== 'CASH'" class="mb-2">
        <label class="form-label small fw-semibold mb-0">Reference no.</label>
        <input v-model="pay.refNo" type="text" maxlength="60" class="form-control form-control-sm" />
      </div>
      <label class="form-label small fw-semibold mb-0">Halagang inabot *</label>
      <div class="input-group mb-2">
        <span class="input-group-text">₱</span>
        <input v-model="pay.tendered" type="number" min="0" step="0.01" class="form-control" autofocus />
        <button class="btn btn-outline-secondary" type="button" @click="pay.tendered = c.balance">Buo</button>
      </div>
      <div v-if="Number(pay.tendered) > 0" class="small">
        <div class="d-flex justify-content-between"><span>Ibabawas sa utang</span><strong>{{ formatPeso(payApplied) }}</strong></div>
        <div class="d-flex justify-content-between"><span>Sukli</span><strong :class="{ 'text-primary': paySukli > 0 }">{{ formatPeso(paySukli) }}</strong></div>
        <div class="d-flex justify-content-between"><span>Matitirang utang</span><strong>{{ formatPeso((cents(c.balance) - cents(payApplied)) / 100) }}</strong></div>
      </div>
      <input v-model="pay.notes" type="text" maxlength="200" class="form-control form-control-sm mt-2" placeholder="Note (optional)" />
      <template #footer>
        <button class="btn btn-light btn-sm" @click="payOpen = false">Cancel</button>
        <button class="btn btn-success btn-sm fw-semibold" :disabled="payBusy || !(Number(pay.tendered) > 0)" @click="submitPay">
          <span v-if="payBusy" class="spinner-border spinner-border-sm me-1"></span>Save
        </button>
      </template>
    </AppModal>

    <!-- Resibo ng bayad -->
    <AppModal v-if="payReceipt" :title="`Bayad ${paymentNoLabel(payReceipt.paymentNo)}`" icon="bi-receipt" @close="payReceipt = null">
      <div class="small" style="font-family: 'Courier New', monospace; max-width: 320px; margin: 0 auto;">
        <div class="d-flex justify-content-between"><span>Utang bago</span><span>{{ formatPeso(payReceipt.balanceBefore) }}</span></div>
        <div class="d-flex justify-content-between"><span>Inabot ({{ METHOD_LABEL[payReceipt.method] }})</span><span>{{ formatPeso(payReceipt.tendered) }}</span></div>
        <div class="d-flex justify-content-between fw-bold"><span>Ibinawas sa utang</span><span>{{ formatPeso(payReceipt.amount) }}</span></div>
        <div class="d-flex justify-content-between"><span>Sukli</span><span>{{ formatPeso(payReceipt.change) }}</span></div>
        <div class="d-flex justify-content-between fw-bold border-top mt-1 pt-1"><span>Natitirang utang</span><span>{{ formatPeso(payReceipt.balanceAfter) }}</span></div>
      </div>
      <template #footer>
        <CashDrawerButton class="me-auto" up :reason="`Bayad ${paymentNoLabel(payReceipt.paymentNo)}`" :btn-class="payReceipt.method === 'CASH' ? 'btn-dark' : 'btn-outline-dark'" />
        <button class="btn btn-outline-primary btn-sm" @click="printPaymentRawBT(payReceipt, auth.receiptInfo, printWidth)"><i class="bi bi-bluetooth me-1"></i>RawBT</button>
        <button class="btn btn-outline-primary btn-sm" @click="printPaymentSystem(payReceipt, auth.receiptInfo, printWidth)"><i class="bi bi-printer me-1"></i>USB / System</button>
        <button class="btn btn-primary btn-sm" @click="payReceipt = null">Done</button>
      </template>
    </AppModal>

    <!-- Void ng bayad -->
    <AppModal v-if="voidPay" :title="`Void ${paymentNoLabel(voidPay.paymentNo)}`" icon="bi-x-octagon" @close="voidPay = null">
      <div v-if="voidErr" class="alert alert-danger py-2 small">{{ voidErr }}</div>
      <p class="small">Ibabalik sa utang ang {{ formatPeso(voidPay.amount) }}. Mananatili sa records na VOIDED.</p>
      <label class="form-label small fw-semibold">Dahilan *</label>
      <input v-model="voidReason" type="text" maxlength="200" class="form-control form-control-sm" />
      <template #footer>
        <button class="btn btn-light btn-sm" @click="voidPay = null">Cancel</button>
        <button class="btn btn-danger btn-sm" :disabled="voidReason.trim().length < 3" @click="doVoidPay">Void</button>
      </template>
    </AppModal>

    <!-- Resibo ng benta -->
    <StatementModal v-if="billOpen" :customer-id="String(id)" @close="billOpen = false" />
    <ReceiptModal v-if="saleOpen" :sale="saleOpen" @close="saleOpen = null" />
    <GiveawayModal v-if="giveOpen && c" :customer-id="String(c._id)" :customer-name="c.name" @close="giveOpen = false" @done="onGiven" />

    <!-- ADMIN: opening / adjust utang -->
    <AppModal v-if="adjOpen" title="Opening / Adjust ng Utang" icon="bi-journal-plus" @close="adjOpen = false">
      <div v-if="adjErr" class="alert alert-danger py-2 small">{{ adjErr }}</div>
      <p class="small text-muted">Para sa utang na nasa kuwaderno bago ang system, o pagtatama. <strong>+</strong> = dagdag, <strong>−</strong> = bawas.</p>
      <label class="form-label small fw-semibold">Halaga (₱)</label>
      <input v-model="adj.amount" type="number" step="0.01" class="form-control form-control-sm mb-2" placeholder="hal. 2500 o -150" />
      <label class="form-label small fw-semibold">Note *</label>
      <input v-model="adj.note" type="text" maxlength="200" class="form-control form-control-sm" />
      <template #footer>
        <button class="btn btn-light btn-sm" @click="adjOpen = false">Cancel</button>
        <button class="btn btn-warning btn-sm fw-semibold" :disabled="!Number(adj.amount) || adj.note.trim().length < 3" @click="submitAdj">Save</button>
      </template>
    </AppModal>

    <EditDepositModal v-if="depEdit" :loans="depEdit" @close="depEdit = null" @saved="onDepSaved" />

    <!-- ADMIN: merge -->
    <AppModal v-if="mg.open" title="I-merge ang dobleng customer" icon="bi-intersect" @close="mg.open = false">
      <div v-if="mg.err" class="alert alert-danger py-2 small">{{ mg.err }}</div>
      <p class="small text-muted mb-2">Para sa iisang customer na nadoble (hal. mali ang spelling). Ililipat kay <b>{{ c.name }}</b> ang lahat ng record ng pipiliin mo: benta, bayad, utang, deposit, hiniram, hulugan at giveaways. Mabubura ang dobleng pangalan.</p>
      <template v-if="!mg.pick">
        <label class="form-label small fw-semibold" for="mgQ">Hanapin ang doble</label>
        <input id="mgQ" v-model="mg.q" type="search" class="form-control form-control-sm" placeholder="Pangalan o numero" autocomplete="off" @input="mgSearch" />
        <div class="list-group list-group-flush small mt-1">
          <button v-for="x in mg.results" :key="x._id" type="button" class="list-group-item list-group-item-action py-1" @click="mgChoose(x)">
            <strong>{{ x.name }}</strong> <span class="text-muted">{{ x.contactNumber }}</span>
            <span v-if="x.customerType" class="badge text-bg-light border ms-1">{{ x.customerType }}</span>
            <span v-if="x.balance" class="text-danger ms-1">utang {{ formatPeso(x.balance) }}</span>
          </button>
          <div v-if="mg.q.trim().length >= 2 && !mg.results.length" class="text-muted py-1">Walang nahanap.</div>
        </div>
      </template>
      <template v-else>
        <div class="row g-2 small align-items-stretch">
          <div class="col-5"><div class="border rounded-3 p-2 h-100 bg-light">
            <div class="text-muted">Isasama (mabubura ang pangalan)</div>
            <div class="fw-bold text-decoration-line-through">{{ mg.pick.name }}</div>
            <div>{{ mg.pick.contactNumber || "—" }}</div>
            <div>Utang: {{ formatPeso(mg.pick.balance) }} · Deposit: {{ formatPeso(mg.pick.depositHeld) }}</div>
            <div v-if="mg.pick.cylindersHeld?.length">Hawak: {{ mg.pick.cylindersHeld.map((g) => `${g.qty}× ${g.brand} ${g.size}`).join(", ") }}</div>
          </div></div>
          <div class="col-2 d-flex align-items-center justify-content-center fs-4 text-primary"><i class="bi bi-arrow-right"></i></div>
          <div class="col-5"><div class="border border-primary rounded-3 p-2 h-100">
            <div class="text-muted">Maiiwan</div>
            <div class="fw-bold">{{ c.name }}</div>
            <div>{{ c.contactNumber || mg.pick.contactNumber || "—" }}</div>
            <div>Utang: <b>{{ formatPeso(c.balance + mg.pick.balance) }}</b> · Deposit: <b>{{ formatPeso(c.depositHeld + mg.pick.depositHeld) }}</b></div>
          </div></div>
        </div>
        <div class="form-text">Ang walang lamang numero, address at uri ay pupunan mula sa doble. Hindi ito maibabalik.</div>
        <button type="button" class="btn btn-link btn-sm p-0 mt-1" @click="mg.pick = null">Pumili ng iba</button>
      </template>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="mg.open = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="!mg.pick || mg.busy" @click="submitMerge">
          <span v-if="mg.busy" class="spinner-border spinner-border-sm me-1"></span>I-merge
        </button>
      </template>
    </AppModal>

    <!-- ADMIN: delete -->
    <AppModal v-if="del.open" title="I-delete ang customer" icon="bi-trash" @close="del.open = false">
      <div v-if="del.err" class="alert alert-danger py-2 small">{{ del.err }}</div>
      <div v-if="blockersOf(c).length" class="alert alert-warning py-2 small">
        <i class="bi bi-exclamation-triangle me-1"></i>Hindi pa mabubura: may {{ blockersOf(c).join(", ") }}. Ayusin muna, o i-<b>Merge</b> sa tamang customer kung doble siya.
      </div>
      <p class="small mb-2">Mabubura nang <b>tuluyan</b> si <b>{{ c.name }}</b>: ang profile, ledger ng utang/deposit, history ng hiniram, at mga tapos na hulugan.</p>
      <p class="small text-muted mb-2">Ang mga <b>benta at bayad</b> niya ay maiiwan sa reports para hindi magbago ang kita at kaha, pero wala nang pangalan ("Binurang customer"). Kung ayaw mo lang siyang makita, gamitin ang <b>I-deactivate</b>.</p>
      <label class="form-label small fw-semibold" for="delName">I-type ang pangalan para kumpirmahin: <span class="text-danger">{{ c.name }}</span></label>
      <input id="delName" v-model="del.confirmName" type="text" class="form-control form-control-sm" autocomplete="off" />
      <template #footer>
        <button class="btn btn-light btn-sm" @click="del.open = false">Cancel</button>
        <button class="btn btn-danger btn-sm fw-semibold" :disabled="del.busy || del.confirmName.trim().toLowerCase() !== c.name.trim().toLowerCase()" @click="submitDelete">
          <span v-if="del.busy" class="spinner-border spinner-border-sm me-1"></span>I-delete
        </button>
      </template>
    </AppModal>

    <!-- ADMIN: i-edit ang dami ng hawak -->
    <AppModal v-if="lq.open" title="I-edit ang dami ng hawak na tangke" icon="bi-pencil-square" @close="lq.open = false">
      <div v-if="lq.err" class="alert alert-danger py-2 small">{{ lq.err }}</div>
      <p class="small text-muted">Pagtatama ng rekord kapag mali ang bilang ng hawak ni {{ c?.name }}. Walang tangkeng papasok o lalabas sa stock, at <b>walang galaw sa kaha</b>. Inaayos lang ang "Nasa Customer" sa Inventory.</p>
      <label class="form-label small fw-semibold" for="lqProd">Tangke</label>
      <select id="lqProd" v-model="lq.productId" class="form-select form-select-sm mb-2" @change="onLqProduct">
        <option value="" disabled>Piliin…</option>
        <option v-for="p in products.filter((x) => x.kind !== 'ACCESSORY')" :key="p._id" :value="p._id">{{ p.brand }} {{ p.size }}</option>
      </select>
      <div v-if="lq.productId" class="row g-2 mb-2 align-items-end">
        <div class="col-6"><div class="small text-muted">Nakatala ngayon</div><div class="fs-5 fw-bold">{{ lqCurrent.length }}</div></div>
        <div class="col-6"><label class="form-label small fw-semibold mb-0" for="lqQty">Tamang dami *</label>
          <input id="lqQty" v-model.number="lq.qty" type="number" min="0" step="1" class="form-control form-control-sm" /></div>
      </div>
      <div v-if="lqDiff > 0" class="mb-2">
        <div class="small mb-1"><i class="bi bi-plus-circle text-success me-1"></i>Madadagdag ang <b>{{ lqDiff }}</b> na tangke.</div>
        <label class="form-label small fw-semibold mb-0" for="lqDep">Deposit na naibayad (kada isa)</label>
        <input id="lqDep" v-model="lq.depositPaid" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="0 kung wala" />
      </div>
      <div v-else-if="lqDiff < 0" class="alert py-2 small mb-2" :class="lqLostDeposit ? 'alert-warning' : 'alert-light border'">
        <i class="bi bi-dash-circle me-1"></i>Aalisin ang <b>{{ -lqDiff }}</b> na tangke (₱0 na deposit muna, tapos ang pinakabago).
        <template v-if="lqLostDeposit"><br>Ang deposit nila (<b>{{ formatPeso(lqLostDeposit) }}</b>) ay aalisin sa deposit ng customer <b>nang walang refund</b>. Kung ibinalik talaga ang tangke at pera, gamitin ang <b>Return</b> sa POS.</template>
      </div>
      <label class="form-label small fw-semibold" for="lqNote">Dahilan *</label>
      <input id="lqNote" v-model="lq.note" type="text" maxlength="200" class="form-control form-control-sm" placeholder="hal. Mali ang na-encode, 2 lang ang hawak" />
      <template #footer>
        <button class="btn btn-light btn-sm" @click="lq.open = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="lq.busy || !lq.productId || !lqDiff || !(Number(lq.qty) >= 0) || lq.note.trim().length < 3" @click="submitLoanQty">
          <span v-if="lq.busy" class="spinner-border spinner-border-sm me-1"></span>I-save
        </button>
      </template>
    </AppModal>

    <!-- ADMIN: opening loans -->
    <AppModal v-if="olOpen" title="Opening: Hawak na Cylinder" icon="bi-box-arrow-in-right" @close="olOpen = false">
      <div v-if="olErr" class="alert alert-danger py-2 small">{{ olErr }}</div>
      <p class="small text-muted">Cylinder na nasa customer na bago pa ang system. Madadagdagan ang "Nasa Customer" sa inventory (hindi babawasan ang FULL).</p>
      <label class="form-label small fw-semibold">Product</label>
      <select v-model="ol.productId" class="form-select form-select-sm mb-2" @change="onOlProduct">
        <option value="" disabled>Piliin…</option>
        <option v-for="p in products" :key="p._id" :value="p._id">{{ p.brand }} {{ p.size }}</option>
      </select>
      <div class="row g-2 mb-2">
        <div class="col-4"><label class="form-label small fw-semibold">Dami</label>
          <input v-model.number="ol.qty" type="number" min="1" step="1" class="form-control form-control-sm" /></div>
        <div class="col-8"><label class="form-label small fw-semibold">Deposit na naibayad (kada isa)</label>
          <input v-model="ol.depositPaid" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="0 kung wala" /></div>
      </div>
      <label class="form-label small fw-semibold">Note</label>
      <input v-model="ol.note" type="text" maxlength="200" class="form-control form-control-sm" />
      <template #footer>
        <button class="btn btn-light btn-sm" @click="olOpen = false">Cancel</button>
        <button class="btn btn-warning btn-sm fw-semibold" :disabled="!ol.productId || !(ol.qty >= 1)" @click="submitOpeningLoan">Save</button>
      </template>
    </AppModal>

    <!-- ADMIN: opening na hulugan -->
    <!-- ADMIN: i-edit ang due dates ng utang -->
    <AppModal v-if="de.open" :title="`Due dates · Benta ${saleNoLabel(de.group.saleNo)}`" icon="bi-calendar2-week" @close="de.open = false">
      <p class="small text-muted mb-2">Utang ng benta: <b>{{ formatPeso(deTotal) }}</b>. Ang bayad ng customer ay pambayad muna sa pinakamatandang utang, saka sa unang due date. "Wala" = tanggalin ang due dates.</p>
      <DueScheduleEditor v-model="de.rows" :total="deTotal" :start-day="de.group.saleDay" :error="deValidation" />
      <div v-if="de.err" class="alert alert-danger py-2 small mb-0">{{ de.err }}</div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="de.open = false">Cancel</button>
        <button class="btn btn-warning btn-sm fw-semibold" :disabled="de.saving || !!deValidation" @click="saveDueEdit">Save</button>
      </template>
    </AppModal>

    <AppModal v-if="oiOpen" title="Opening: Hulugan" icon="bi-calendar2-check" @close="oiOpen = false">
      <div v-if="oiErr" class="alert alert-danger py-2 small">{{ oiErr }}</div>
      <p class="small text-muted">Hulugan na nasimulan bago pa ang system (galing sa kuwaderno). Hindi ito papasok sa benta o kaha ngayon —
        ang susunod na hulog lang. Madadagdagan ang "Nasa Customer" sa inventory hanggang bayad nang buo.</p>
      <label class="form-label small fw-semibold" for="oiProd">Tangke</label>
      <select id="oiProd" v-model="oi.productId" class="form-select form-select-sm mb-2" @change="onOiProduct">
        <option value="" disabled>Piliin…</option>
        <option v-for="p in oiProducts" :key="p._id" :value="p._id">{{ p.brand }} {{ p.size }}</option>
      </select>
      <div class="row g-2 mb-2">
        <div class="col-6"><label class="form-label small fw-semibold" for="oiTotal">Kabuuang presyo ng hulugan</label>
          <input id="oiTotal" v-model="oi.totalPrice" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="hal. 3600" /></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="oiPaid">Nabayaran na (lahat ng nauna)</label>
          <input id="oiPaid" v-model="oi.paidBefore" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="kasama ang downpayment" /></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="oiMonths">Natitirang buwan</label>
          <input id="oiMonths" v-model="oi.monthsLeft" type="number" min="1" max="24" step="1" class="form-control form-control-sm" placeholder="1–24" /></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="oiDue">Susunod na due date</label>
          <input id="oiDue" v-model="oi.nextDueDay" type="date" class="form-control form-control-sm" /></div>
      </div>
      <div class="border rounded-3 p-2 small mb-2 bg-light">
        Natitirang balanse: <strong>{{ formatPeso(oiRemaining) }}</strong>
        <span v-if="oiMonthly > 0"> · ≈ <strong>{{ formatPeso(oiMonthly) }}</strong>/buwan × {{ oi.monthsLeft }}</span>
        <div v-if="Number(oi.totalPrice) > 0 && oiRemaining <= 0" class="text-danger">Bayad na lahat — hindi na ito hulugan.</div>
      </div>
      <label class="form-label small fw-semibold" for="oiNote">Note (optional)</label>
      <input id="oiNote" v-model="oi.note" type="text" maxlength="300" class="form-control form-control-sm" placeholder="hal. kuwaderno p.12, nagsimula Hulyo 2026" />
      <template #footer>
        <button class="btn btn-light btn-sm" @click="oiOpen = false">Cancel</button>
        <button class="btn btn-warning btn-sm fw-semibold" :disabled="!oiValid || oiSaving" @click="submitOpeningInstallment">Save</button>
      </template>
    </AppModal>
  </div>
</template>
