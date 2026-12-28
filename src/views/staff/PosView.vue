<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import CustomerPicker from "../../components/CustomerPicker.vue";
import ReceiptModal from "../../components/ReceiptModal.vue";
import AppModal from "../../components/AppModal.vue";
import { formatPeso } from "../../composables/useMoney.js";
import { LINE_LABEL, saleNoLabel, payParts } from "../../utils/receipt.js";
import { useRoute, useRouter } from "vue-router";
import ScanModal from "../../components/ScanModal.vue";
import ProductSearch from "../../components/ProductSearch.vue";
import { findByScan, parseScan } from "../../utils/productQr.js";
import { useScanWedge } from "../../composables/useScanWedge.js";
import { businessDay } from "../../utils/phTime.js";
import { fmtBizDay } from "../../utils/tracking.js";
import DueScheduleEditor from "../../components/DueScheduleEditor.vue";
import { dueError, duePayload, fmtDueDay, dueWhen } from "../../utils/utangDue.js";
import { DISCOUNT_TYPES, discountEntry, discountOf, minusMoney } from "../../utils/customerDiscount.js";
import { offline, cachedProducts, queueSale, cacheDiscounts, push as pushOffline, isNetworkError } from "../../offline/sync.js";
import { offlineQuote, offlinePayment, OfflineError } from "../../offline/quote.js";

const auth = useAuthStore();
// embedded = nakabukas sa loob ng Sales Record (modal) para i-edit ang isang benta; walang header/route
const props = defineProps({ editId: { type: String, default: "" }, embedded: { type: Boolean, default: false } });
const emit = defineEmits(["done", "cancel"]);
const settings = computed(() => auth.settings || {});

// ===== Backdate (ADMIN lang; hanggang 31 araw pabalik) =====
// Hindi nare-reset sa Clear para tuloy-tuloy ang pag-encode ng mga benta ng isang nakaraang araw.
const MAX_BACKDATE_DAYS = 31;
const todayDay = ref(businessDay());
const minDay = computed(() => businessDay(new Date(Date.now() - MAX_BACKDATE_DAYS * 86400000)));
const saleDay = ref(todayDay.value);
const isBackdated = computed(() => auth.isAdmin && saleDay.value && saleDay.value !== todayDay.value);
function setSaleDay(v) {
  todayDay.value = businessDay();
  if (!v || v > todayDay.value) v = todayDay.value;
  if (v < minDay.value) v = minDay.value;
  saleDay.value = v;
}
const products = ref([]);
const loadErr = ref("");
// ===== Offline mode: walang internet → kuwenta sa device, benta sa outbox (ipapadala mamaya) =====
const isOffline = computed(() => !offline.online);

const LINE_META = {
  // Refill = empty ng customer → full namin, PAREHONG brand. Swap = IBANG brand ang empty ng customer.
  REFILL:      { hint: "Parehong brand", icon: "bi-arrow-repeat",     theme: "mode-refill" },
  SWAP:        { hint: "Ibang brand",    icon: "bi-arrow-left-right", theme: "mode-swap" },
  NEW_SET:     { hint: "Buong set",    icon: "bi-plus-square",        theme: "mode-newset" },
  BORROW:      { hint: "Pahiram",      icon: "bi-box-arrow-up-right", theme: "mode-borrow" },
  RETURN:      { hint: "Sauli tangke", icon: "bi-box-arrow-in-left",  theme: "mode-return" },
  INSTALLMENT: { hint: "Hulugan",      icon: "bi-calendar2-check",    theme: "mode-installment" },
};

// Discount kada tangke ng customer: autoDisc = kusang nilagay ang presyo mula sa naka-set na discount;
// saveDisc = i-save ang binagong presyo bilang bagong discount niya.
const newClientId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
let uid = 0;
const editSale = ref(null); // benta na ine-edit (null = bagong benta)
const blankLine = () => ({ uid: ++uid, lineType: "REFILL", productId: "", qty: 1, unitPrice: "", emptyProductId: "", swapFee: "", returnCondition: "EMPTY", depositAmount: "", inst: { totalPrice: "", downpayment: "", months: "" }, prefilled: false, autoDisc: false, saveDisc: !editSale.value });

// Split payment: halaga kada paraan; ang kulang sa kabuuan ay utang
const blankSplit = () => ({ CASH: "", GCASH: "", BANK: "", gcashRef: "", bankRef: "" });
const SPLIT_ROWS = [
  { key: "CASH", label: "Cash", icon: "bi-cash" },
  { key: "GCASH", label: "GCash", icon: "bi-phone", ref: "gcashRef" },
  { key: "BANK", label: "Bank", icon: "bi-bank", ref: "bankRef" },
];

const form = reactive({
  clientId: newClientId(),
  customer: null,
  lines: [blankLine()],
  discount: "",
  discountReason: "",
  deliveryFee: "",
  paymentMode: "PAID",
  paymentMethod: "CASH",
  paymentRefNo: "",
  split: blankSplit(),
  cashTendered: "",
  notes: "",
  delivery: { enabled: false, address: "", contact: "", notes: "", riderId: "", scheduledAt: "" },
});
const riders = ref([]);
function toggleDelivery() {
  const d = form.delivery;
  d.enabled = !d.enabled;
  if (d.enabled) {
    if (!d.address) d.address = form.customer?.address || "";
    if (!d.contact) d.contact = form.customer?.contactNumber || "";
    const fee = prefillInfo.value?.deliveryFee || settings.value.defaultDeliveryFee;
    if (form.deliveryFee === "" && fee) { form.deliveryFee = fee; autoFee = fee; }
    form.paymentMode = "COD";
    if (!riders.value.length) api.get("/deliveries/riders").then((r) => { riders.value = r.data; pickPendingRider(); }).catch(() => {});
  } else {
    if (form.paymentMode === "COD") form.paymentMode = "PAID";
    if (autoFee !== null && Number(form.deliveryFee) === Number(autoFee)) form.deliveryFee = "";
    autoFee = null;
  }
}
let autoFee = null;
let pendingRiderId = null;
function pickPendingRider() {
  if (!pendingRiderId || !riders.value.length) return;
  if (riders.value.some((r) => String(r._id) === pendingRiderId)) form.delivery.riderId = pendingRiderId;
  pendingRiderId = null;
}
watch(() => form.customer?._id, () => {
  if (!form.delivery.enabled) return;
  form.delivery.address = form.customer?.address || "";
  form.delivery.contact = form.customer?.contactNumber || "";
});
const prefillInfo = ref(null);

const productById = (id) => products.value.find((p) => p._id === id);
const isAcc = (p) => p?.kind === "ACCESSORY";
const tanks = computed(() => products.value.filter((p) => !isAcc(p)));
const accessories = computed(() => products.value.filter(isAcc));
const TANK_TYPES = computed(() => ["REFILL", "SWAP", "NEW_SET", "BORROW", "RETURN", ...(settings.value.enableInstallment ? ["INSTALLMENT"] : [])]);
const tankCashPrice = (p) => (p ? Math.max(0, Math.round((p.newSetPrice - p.refillPrice) * 100)) / 100 : 0);
const instMonths = (l) => Number(l.inst.months || settings.value.installmentMonths || 6);
const instTotal = (l) => (l.inst.totalPrice === "" ? tankCashPrice(productById(l.productId)) : Number(l.inst.totalPrice));
const instMonthly = (l) => {
  const rest = Math.round(instTotal(l) * 100) - Math.round(Number(l.inst.downpayment || 0) * 100);
  return rest > 0 ? Math.floor(rest / instMonths(l)) / 100 : 0;
};
const hasInstallment = computed(() => form.lines.some((l) => l.lineType === "INSTALLMENT"));
const heldOf = (productId) => {
  const base = (form.customer?.cylindersHeld || []).find((h) => String(h.product) === String(productId))?.qty || 0;
  // Edit: ang isinauli ng lumang benta ay babalik sa hawak bago ang kapalit
  const back = editSale.value && String(editSale.value.customer) === String(form.customer?._id)
    ? editSale.value.lines.filter((l) => l.lineType === "RETURN" && String(l.product) === String(productId)).reduce((t, l) => t + l.qty, 0)
    : 0;
  return base + back;
};
// ===== Discount kada tangke ng customer =====
const discountable = (l) => !!form.customer && !!l.productId && DISCOUNT_TYPES.includes(l.lineType);
const setDisc = (l) => (discountable(l) ? discountOf(form.customer, l.productId) : 0); // naka-set na discount
const lineDisc = (l) => (l.unitPrice === "" ? 0 : minusMoney(listPriceOf(l), l.unitPrice)); // discount ng presyo ngayon
const discChanged = (l) => discountable(l) && !isBackdated.value && !l.autoDisc && lineDisc(l) !== setDisc(l);
function useSetDiscount(l) {
  const d = setDisc(l);
  l.autoDisc = d > 0;
  l.unitPrice = d > 0 ? minusMoney(listPriceOf(l), d) : "";
}
const listPriceOf = (l) => {
  const p = productById(l.productId);
  if (!p) return 0;
  return l.lineType === "NEW_SET" ? p.newSetPrice : l.lineType === "RETURN" ? 0 : p.refillPrice;
};

function tilePriceOf(l, p) {
  if (!p) return 0;
  if (isAcc(p)) return p.refillPrice;
  if (l.lineType === "NEW_SET" || l.lineType === "INSTALLMENT") return p.newSetPrice;
  if (l.lineType === "RETURN") return 0;
  return p.refillPrice;
}

function selectProduct(l, productId) {
  l.productId = productId;
  onProductOrType(l);
}

function typesFor(l) {
  const p = productById(l.productId);
  if (isAcc(p)) return ["ACCESSORY"];
  const t = ["REFILL"];
  if (!p || emptyOptions(l).length) t.push("SWAP"); // kailangan may ibang brand na parehong size
  if (!p || p.newSetPrice > 0) t.push("NEW_SET");
  if (form.customer) t.push("BORROW");
  if (isOffline.value) return t; // Return at Hulugan: kailangan ng internet
  if (settings.value.enableInstallment && form.customer && (!p || p.newSetPrice > 0)) t.push("INSTALLMENT");
  if (form.customer && (!p || heldOf(p._id) > 0)) t.push("RETURN");
  return t;
}
// Swap: mga tangkeng IBANG brand pero parehong size (ang empty na dala ng customer)
function emptyOptions(l) {
  const p = productById(l.productId);
  if (!p) return [];
  return tanks.value.filter((x) => x._id !== p._id && x.brand !== p.brand && x.size.toLowerCase() === p.size.toLowerCase());
}
const isCross = (l) => l.lineType === "SWAP" && l.emptyProductId && l.emptyProductId !== l.productId;

function onProductOrType(l) {
  l.prefilled = false;
  const ts = typesFor(l);
  if (!ts.includes(l.lineType)) l.lineType = ts.includes("REFILL") ? "REFILL" : ts[0];
  if (l.lineType !== "BORROW") l.depositAmount = "";
  if (l.lineType === "INSTALLMENT") l.qty = 1;
  if (l.lineType !== "SWAP") { l.emptyProductId = ""; l.swapFee = ""; }
  else {
    const opts = emptyOptions(l);
    if (l.emptyProductId && !opts.some((p) => String(p._id) === String(l.emptyProductId))) { l.emptyProductId = ""; l.swapFee = ""; }
    if (!l.emptyProductId && opts.length === 1) l.emptyProductId = opts[0]._id; // iisa lang ang pwede → piliin na
  }
  useSetDiscount(l); // list price, o may bawas kapag may naka-set na discount ang customer
}
const addLine = () => form.lines.push(blankLine());
const removeLine = (i) => { form.lines.splice(i, 1); if (!form.lines.length) addLine(); };

// Hiwalay ang tangke at accessories sa screen (iisang form.lines pa rin sa loob).
// Tangke = line card na may product buttons; accessory = compact na row sa ilalim ng search box.
const tankLines = computed(() => form.lines.map((l, i) => ({ l, i })).filter(({ l }) => !isAcc(productById(l.productId))));
const accLines = computed(() => form.lines.map((l, i) => ({ l, i })).filter(({ l }) => isAcc(productById(l.productId))));
const filledCount = computed(() => form.lines.filter((l) => l.productId).length);

// Accessory mula sa search: nasa order na → +1; kung wala pa → bagong line
function addAccessory(p) {
  const l = form.lines.find((x) => x.productId === p._id);
  if (l) { l.qty = Number(l.qty || 0) + 1; return l; }
  form.lines.push({ ...blankLine(), lineType: "ACCESSORY", productId: p._id });
  return form.lines[form.lines.length - 1];
}
// ===== Due dates ng utang (customer) =====
const custDue = ref(null); // { summary, items }
watch(() => form.customer?._id, async (id) => {
  custDue.value = null;
  if (!id) return;
  try {
    const { data } = await api.get("/customers/utang-due", { params: { customerId: id } });
    if (form.customer?._id === id) custDue.value = data;
  } catch { /* hindi hinaharang ang benta */ }
});
const custDueOpen = computed(() => (custDue.value?.items || []).filter((i) => i.status !== "PAID"));
const custDueAlert = computed(() => {
  const s = custDue.value?.summary;
  if (!s) return null;
  const first = custDueOpen.value[0];
  if (s.overdueCount) return { cls: "alert-danger", icon: "bi-exclamation-triangle-fill", text: `May overdue na utang: ${formatPeso(s.overdueAmount)}`, first };
  if (s.todayCount) return { cls: "alert-warning", icon: "bi-alarm", text: `May utang na due ngayon: ${formatPeso(s.todayAmount)}`, first };
  if (s.soonCount) return { cls: "alert-info", icon: "bi-calendar2-week", text: `May utang na due sa loob ng 7 araw: ${formatPeso(s.soonAmount)}`, first };
  return null;
});

// Pinalitan ang customer pagkatapos pumili ng tangke → presyo ayon sa discount ng bagong customer.
// Hindi ginagalaw ang presyong tinype ng cashier, o ang mga line ng benta na binuksan para i-edit.
watch(() => form.customer?._id, (id) => {
  const sameSale = editSale.value && String(editSale.value.customer) === String(id);
  form.lines.forEach((l) => { if (l.productId && (l.autoDisc || (l.unitPrice === "" && !sameSale))) useSetDiscount(l); });
});

// ===== Last-order prefill =====
const pristine = () => form.lines.every((l) => !l.productId);
watch(() => form.customer?._id, async (id) => {
  prefillInfo.value = null;
  if (!id || !pristine()) return;
  try {
    const { data } = await api.get(`/customers/${id}/last-order`);
    if (!data || form.customer?._id !== id || !pristine()) return;
    const lines = data.lines
      .filter((l) => productById(String(l.productId)))
      .map((l) => {
        const cross = l.emptyProductId && String(l.emptyProductId) !== String(l.productId);
        // SWAP na walang ibang brand na empty = Refill (parehong brand)
        const lineType = l.lineType === "SWAP" && !cross ? "REFILL" : l.lineType;
        const line = {
          ...blankLine(),
          lineType, productId: String(l.productId), qty: l.qty,
          unitPrice: l.unitPrice,
          emptyProductId: lineType === "SWAP" ? String(l.emptyProductId) : "",
          swapFee: lineType === "SWAP" ? l.swapFee || "" : "", prefilled: true,
        };
        // Gas: kasalukuyang list price − naka-set na discount. Kung wala pang naka-set, ang bawas sa huling order.
        if (discountable(line)) {
          if (discountEntry(form.customer, line.productId)) useSetDiscount(line);
          else if (l.priceDiscount > 0) line.unitPrice = minusMoney(listPriceOf(line), l.priceDiscount);
          else if (!(l.unitPrice > l.listPrice)) line.unitPrice = "";
        }
        return line;
      });
    if (!lines.length) return;
    form.lines = lines;
    prefillInfo.value = { saleNo: data.saleNo, saleDate: data.saleDate, deliveryFee: data.deliveryFee || 0 };

    // May naka-set nang discount kada tangke → huwag nang doblehin ng discount ng huling order
    if (Number(data.discount) > 0 && !(form.customer.priceDiscounts || []).some((d) => d.amount > 0)) { form.discount = data.discount; form.discountReason = data.discountReason || ""; }
    if (data.notes) form.notes = data.notes;
    if (["CASH", "GCASH", "BANK"].includes(data.paymentMethod)) form.paymentMethod = data.paymentMethod;
    if (data.delivery && settings.value.enableDelivery && !form.delivery.enabled) {
      toggleDelivery();
      Object.assign(form.delivery, {
        address: data.delivery.address || form.delivery.address,
        contact: data.delivery.contact || form.delivery.contact,
        notes: data.delivery.notes || "",
      });
      if (data.delivery.riderId) pendingRiderId = String(data.delivery.riderId);
      pickPendingRider();
    }
    const mode = data.paymentMode;
    if (mode === "COD") form.paymentMode = form.delivery.enabled ? "COD" : "PAID";
    else if (["CREDIT", "PARTIAL"].includes(mode)) form.paymentMode = settings.value.enableCredit ? (mode === "PARTIAL" ? "SPLIT" : mode) : "PAID";
    else if (mode === "PAID") form.paymentMode = "PAID";
  } catch { /* manual fallback */ }
});

const belowList = (l) => l.unitPrice !== "" && l.lineType !== "RETURN" && Number(l.unitPrice) < listPriceOf(l);
const useListPrice = (l) => { l.unitPrice = ""; l.autoDisc = false; };

// ===== Quote (backend preview) =====
const quote = ref(null);
const quoteErr = ref("");
const quoting = ref(false);
let qTimer = null;
let qSeq = 0;

// Blangkong line (walang napiling produkto) = hindi kasama, para puwedeng accessories lang ang order
const payloadLines = () =>
  form.lines.filter((l) => l.productId).map((l) => ({
    lineType: l.lineType,
    productId: l.productId,
    qty: Number(l.qty),
    // Naka-set na discount: ang server ang magbabawas sa pinakabagong list price
    ...(l.autoDisc && discountable(l) ? { useCustomerDiscount: true }
      : l.lineType !== "RETURN" && l.unitPrice !== "" ? { unitPrice: Number(l.unitPrice) } : {}),
    ...(discChanged(l) && l.saveDisc ? { newDiscount: lineDisc(l) } : {}),
    ...(l.lineType === "SWAP" && l.emptyProductId ? { emptyProductId: l.emptyProductId } : {}),
    ...(isCross(l) && l.swapFee !== "" ? { swapFee: Number(l.swapFee) } : {}),
    ...(l.lineType === "RETURN" ? { returnCondition: l.returnCondition } : {}),
    ...(l.lineType === "BORROW" && l.depositAmount !== "" ? { depositAmount: Number(l.depositAmount) } : {}),
    ...(l.lineType === "INSTALLMENT" ? { installment: {
      ...(l.inst.totalPrice !== "" ? { totalPrice: Number(l.inst.totalPrice) } : {}),
      ...(l.inst.downpayment !== "" ? { downpayment: Number(l.inst.downpayment) } : {}),
      months: instMonths(l),
    } } : {}),
  }));
const baseBody = () => ({
  customerId: form.customer?._id || null,
  lines: payloadLines(),
  discount: form.discount === "" ? 0 : Number(form.discount),
  discountReason: form.discountReason,
  deliveryFee: settings.value.enableDelivery && form.deliveryFee !== "" ? Number(form.deliveryFee) : 0,
  delivery: form.delivery.enabled ? { enabled: true } : undefined,
  ...(isBackdated.value && !editSale.value ? { saleDay: saleDay.value } : {}),
});
const ready = computed(() => {
  const filled = form.lines.filter((l) => l.productId);
  // Swap: kailangang napili ang brand ng empty ng customer
  return filled.length > 0 && filled.every((l) => Number(l.qty) >= 1 && (l.lineType !== "SWAP" || l.emptyProductId));
});

// Offline: hindi pwede ang delivery at backdate
watch(isOffline, (off) => {
  if (!off) return;
  if (form.delivery.enabled) toggleDelivery();
  setSaleDay(todayDay.value);
  form.lines.forEach((l) => { if (["RETURN", "INSTALLMENT"].includes(l.lineType)) onProductOrType(l); });
});
const localQuote = () => offlineQuote(baseBody(), { products: products.value, settings: settings.value, customer: form.customer });

watch(
  () => [form.lines, form.customer?._id, form.discount, form.discountReason, form.deliveryFee, form.delivery.enabled, saleDay.value, isOffline.value],
  () => {
    clearTimeout(qTimer);
    if (!ready.value) { quote.value = null; quoteErr.value = ""; return; }
    qTimer = setTimeout(async () => {
      const my = ++qSeq;
      quoting.value = true;
      const local = () => {
        try { quote.value = localQuote(); quoteErr.value = ""; } catch (e) { quote.value = null; quoteErr.value = e.message; }
      };
      try {
        if (isOffline.value) { local(); return; }
        const url = editSale.value ? `/sales/${editSale.value._id}/quote` : "/sales/quote";
        const { data } = await api.post(url, { ...baseBody(), paymentMode: "PAID" });
        if (my === qSeq) { quote.value = data; quoteErr.value = ""; offline.online = true; }
      } catch (e) {
        if (my !== qSeq) return;
        if (isNetworkError(e)) { offline.online = false; local(); }
        else { quote.value = null; quoteErr.value = errMsg(e); }
      } finally {
        if (my === qSeq) quoting.value = false;
      }
    }, isOffline.value ? 50 : 350);
  },
  { deep: true }
);

const cents = (v) => Math.round(Number(v || 0) * 100);
const isSplit = computed(() => form.paymentMode === "SPLIT");
const splitSum = computed(() => SPLIT_ROWS.reduce((s, r) => s + cents(form.split[r.key]), 0));
const splitErr = computed(() => {
  if (!isSplit.value || !quote.value || !(quote.value.amountDue > 0)) return "";
  if (SPLIT_ROWS.some((r) => cents(form.split[r.key]) < 0)) return "Hindi puwede ang negative na halaga.";
  if (!splitSum.value) return "Ilagay ang halaga sa bawat paraan ng bayad.";
  const rest = cents(quote.value.amountDue) - splitSum.value;
  if (rest < 0) return `Lampas ng ${formatPeso(-rest / 100)} sa babayaran.`;
  if (rest > 0 && !canCredit.value) return `Kulang pa ng ${formatPeso(rest / 100)}.${settings.value.enableCredit && !hasInstallment.value ? " Pumili ng customer kung uutangin ang kulang." : ""}`;
  return "";
});
const paidNow = computed(() => {
  if (!quote.value) return 0;
  const due = cents(quote.value.amountDue);
  if (form.paymentMode === "CREDIT" || form.paymentMode === "COD") return 0;
  if (isSplit.value) return Math.min(splitSum.value, due);
  return due;
});
// Bahaging cash (dito lang kinukuwenta ang sukli); null = walang cash sa bayad
const cashPart = computed(() => {
  if (["CREDIT", "COD"].includes(form.paymentMode)) return null;
  if (isSplit.value) return cents(form.split.CASH) > 0 ? cents(form.split.CASH) : null;
  return form.paymentMethod === "CASH" ? paidNow.value : null;
});
// Ilagay sa paraang ito ang lahat ng natitira
const splitRest = (key) => Math.max(0, cents(quote.value?.amountDue) - splitSum.value + cents(form.split[key]));
const fillRest = (key) => { form.split[key] = (splitRest(key) / 100).toFixed(2); };
const utangNow = computed(() => (quote.value && form.paymentMode !== "COD" ? (cents(quote.value.amountDue) - paidNow.value) / 100 : 0));
const sukli = computed(() => (form.cashTendered === "" || cashPart.value === null ? null : (cents(form.cashTendered) - cashPart.value) / 100));
const canCredit = computed(() => settings.value.enableCredit && !!form.customer && !hasInstallment.value);
// Due dates: kapag Utang/Partial at may magiging utang
const dueRows = ref([]);
const showDue = computed(() => !isOffline.value && canCredit.value && ["CREDIT", "SPLIT"].includes(form.paymentMode) && !splitErr.value && utangNow.value > 0);
const dueErr = computed(() => (showDue.value && dueRows.value.length ? dueError(dueRows.value, utangNow.value, saleDay.value) : ""));
watch(hasInstallment, (on) => { if (on) form.paymentMode = "PAID"; });
watch(canCredit, (ok) => { if (!ok && form.paymentMode === "CREDIT") form.paymentMode = "PAID"; });

function setExactCash() {
  form.cashTendered = ((cashPart.value || 0) / 100).toFixed(2);
}
function addCash(amount) {
  const current = Number(form.cashTendered || 0);
  form.cashTendered = (current + amount).toFixed(2);
}

// ===== I-edit ang benta (galing Sales Record: /pos?edit=<id>) =====
// Papalitan ang luma: void + bagong benta sa parehong araw at oras (sa server, iisang transaction).
const editReason = ref("");
const editErr = ref("");
const editBlocked = computed(() => !!editSale.value && editReason.value.trim().length < 3);
async function loadEdit(id) {
  editErr.value = "";
  try {
    const { data: s } = await api.get(`/sales/${id}`);
    if (s.status !== "ACTIVE") throw new Error(s.replacedByNo ? `Na-edit na ang benta na ito (pinalitan ng ${saleNoLabel(s.replacedByNo)}).` : "Naka-void na ang benta na ito.");
    if (s.delivery?.isDelivery) throw new Error("Hindi ma-edit ang delivery na benta. I-void at gumawa ng bago.");
    const missing = s.lines.filter((l) => !productById(String(l.product)));
    if (missing.length) throw new Error(`Hindi active ang ${missing.map((l) => `${l.brand} ${l.size}`).join(", ")} — i-activate muna sa Products bago i-edit.`);
    const customer = s.customer ? (await api.get(`/customers/${s.customer}`)).data : null;
    editSale.value = s;
    editReason.value = "";
    setSaleDay(s.businessDay);
    saleDay.value = s.businessDay;
    Object.assign(form, {
      clientId: newClientId(),
      customer,
      lines: s.lines.map((l) => ({
        ...blankLine(),
        lineType: l.lineType, productId: String(l.product), qty: l.qty,
        unitPrice: l.priceOverridden ? l.unitPrice : "",
        emptyProductId: l.lineType === "SWAP" && l.emptyProduct ? String(l.emptyProduct) : "",
        swapFee: l.lineType === "SWAP" && l.swapFee ? l.swapFee : "",
        returnCondition: l.returnCondition || "EMPTY",
        depositAmount: l.lineType === "BORROW" ? l.depositAmount : "",
        inst: l.installment
          ? { totalPrice: l.installment.totalPrice, downpayment: l.installment.downpayment, months: l.installment.months }
          : { totalPrice: "", downpayment: "", months: "" },
      })),
      discount: Number(s.discount) > 0 ? s.discount : "",
      discountReason: s.discountReason || "",
      deliveryFee: Number(s.deliveryFee) > 0 ? s.deliveryFee : "",
      paymentMode: s.paymentStatus === "CREDIT" ? "CREDIT" : s.splitPayments?.length || s.paymentStatus === "PARTIAL" ? "SPLIT" : "PAID",
      paymentMethod: s.paymentMethod || "CASH",
      paymentRefNo: s.paymentRefNo || "",
      split: s.splitPayments?.length || s.paymentStatus === "PARTIAL"
        ? payParts(s).reduce((o, p) => {
          o[p.method] = p.amount;
          const ref = SPLIT_ROWS.find((r) => r.key === p.method).ref;
          if (ref) o[ref] = p.refNo || "";
          return o;
        }, blankSplit())
        : blankSplit(),
      cashTendered: "",
      notes: s.notes || "",
      delivery: { enabled: false, address: "", contact: "", notes: "", riderId: "", scheduledAt: "" },
    });
    prefillInfo.value = null;
    dueRows.value = (s.dueSchedule || []).map((r) => ({ dueDay: r.dueDay, amount: Number(r.amount).toFixed(2) }));
  } catch (e) {
    editErr.value = e.response ? errMsg(e, "Hindi mabuksan ang benta.") : e.message;
    if (route.query.edit) router.replace({ query: { ...route.query, edit: undefined } });
  }
}
function cancelEdit() {
  if (props.embedded) { emit("cancel"); return; }
  reset();
  router.push("/sales");
}

// ===== Save =====
const saving = ref(false);
const saveErr = ref("");
const receipt = ref(null);

// Bayad na ipapadala. Split na iisa lang ang may halaga = karaniwang bayad (buo o may utang).
function paymentBody() {
  if (quote.value && quote.value.amountDue === 0) return { paymentMode: "PAID", paymentMethod: "CASH", paymentRefNo: "" };
  if (!isSplit.value) {
    return { paymentMode: form.paymentMode, paymentMethod: form.paymentMethod, paymentRefNo: form.paymentMethod === "CASH" ? "" : form.paymentRefNo };
  }
  const parts = SPLIT_ROWS.filter((r) => cents(form.split[r.key]) > 0)
    .map((r) => ({ method: r.key, amount: cents(form.split[r.key]) / 100, refNo: r.ref ? form.split[r.ref].trim() : "" }));
  return {
    paymentMode: utangNow.value > 0 ? "PARTIAL" : "PAID",
    ...(utangNow.value > 0 ? { amountPaid: splitSum.value / 100 } : {}),
    paymentMethod: parts[0].method, paymentRefNo: parts.find((p) => p.refNo)?.refNo || "",
    ...(parts.length > 1 ? { payments: parts } : {}),
  };
}

async function save() {
  saveErr.value = "";
  saving.value = true;
  try {
    const body = {
      ...baseBody(),
      clientId: form.clientId,
      ...paymentBody(),
      ...(form.cashTendered !== "" && cashPart.value !== null ? { cashTendered: Number(form.cashTendered) } : {}),
      notes: form.notes,
      ...(showDue.value && dueRows.value.length ? { dueSchedule: duePayload(dueRows.value) } : {}),
      ...(form.delivery.enabled ? { delivery: {
        enabled: true, address: form.delivery.address, contact: form.delivery.contact, notes: form.delivery.notes,
        riderId: form.delivery.riderId || undefined,
        scheduledAt: form.delivery.scheduledAt ? new Date(form.delivery.scheduledAt).toISOString() : undefined,
      } } : {}),
    };
    if (editSale.value) {
      if (isOffline.value) throw new Error("Kailangan ng internet para mag-edit ng benta.");
      const { data } = await api.put(`/sales/${editSale.value._id}`, { ...body, editReason: editReason.value });
      if (props.embedded) { emit("done", data); return; }
      receipt.value = data;
      return;
    }
    if (isOffline.value) { await saveOffline(body); return; }
    try {
      const { data } = await api.post("/sales", body);
      receipt.value = data;
      offline.online = true;
    } catch (e) {
      // Walang sagot (nawala ang internet) → sa outbox; ligtas kahit umabot pala sa server (clientId)
      if (isNetworkError(e)) { offline.online = false; await saveOffline(body); return; }
      throw e;
    }
  } catch (e) {
    saveErr.value = e instanceof OfflineError || !e.response ? e.message : errMsg(e, "Hindi ma-save ang benta.");
  } finally {
    saving.value = false;
  }
}

// Offline: kuwenta sa device → outbox → resibong may tatak na OFFLINE (wala pang numero)
async function saveOffline(body) {
  const at = new Date();
  const q = offlineQuote(body, { products: products.value, settings: settings.value, customer: form.customer, at });
  const pay = offlinePayment(q, {
    paymentMode: body.paymentMode, amountPaid: body.amountPaid, cashTendered: body.cashTendered, payments: body.payments,
    settings: settings.value, customer: form.customer,
  });
  const sendBody = { ...body, offlineAt: at.toISOString() };
  // Ang mismong siningil sa customer ang ipapadala (baka magbago ang discount bago ang sync)
  sendBody.lines = body.lines.map(({ useCustomerDiscount, ...l }, i) => (useCustomerDiscount ? { ...l, unitPrice: q.lines[i].unitPrice } : l));
  delete sendBody.saleDay;
  delete sendBody.dueSchedule;
  delete sendBody.delivery;
  await queueSale(auth, { clientId: body.clientId, body: sendBody, summary: {
    at: at.toISOString(), customerName: form.customer?.name || "Walk-in", amountDue: q.amountDue,
    // Para sa offline na Cash Count: araw ng benta at cash na pumasok sa kaha
    day: businessDay(at), cash: payParts({ ...body, ...pay }).find((p) => p.method === "CASH")?.amount || 0,
    items: q.lines.map((l) => `${l.qty}× ${l.brand} ${l.size}`).join(", "),
  } });
  await cacheDiscounts(auth, body.customerId, body.lines.filter((l) => l.newDiscount !== undefined).map((l) => ({ product: l.productId, amount: l.newDiscount }))).catch(() => {});
  receipt.value = {
    ...q, ...pay, saleNo: null, offline: true, status: "ACTIVE", saleDate: at.toISOString(),
    createdByName: auth.username, customer: form.customer?._id || null, customerName: form.customer?.name || "Walk-in",
    paymentMethod: body.paymentMethod, paymentRefNo: body.paymentRefNo, dueSchedule: [],
  };
  pushOffline(auth).catch(() => {}); // baka may internet na pala
}

function reset() {
  receipt.value = null;
  if (editSale.value) {
    editSale.value = null;
    editReason.value = "";
    setSaleDay(todayDay.value);
    if (route.query.edit) router.replace({ query: { ...route.query, edit: undefined } });
  }
  Object.assign(form, {
    clientId: newClientId(), customer: null, lines: [blankLine()], discount: "", discountReason: "",
    deliveryFee: "", paymentMode: "PAID", paymentMethod: "CASH", paymentRefNo: "", split: blankSplit(), cashTendered: "", notes: "",
    delivery: { enabled: false, address: "", contact: "", notes: "", riderId: "", scheduledAt: "" },
  });
  prefillInfo.value = null;
  dueRows.value = [];
  autoFee = null;
  pendingRiderId = null;
  quote.value = null;
  saveErr.value = "";
  loadProducts();
}

async function loadProducts() {
  loadErr.value = "";
  try {
    if (isOffline.value) throw Object.assign(new Error("offline"), { offline: true });
    products.value = (await api.get("/products")).data;
  } catch (e) {
    if (e.offline || isNetworkError(e)) {
      offline.online = false;
      const cached = await cachedProducts(auth).catch(() => null);
      if (cached) { products.value = cached.filter((p) => p.active !== false); return; }
      loadErr.value = "Walang internet at wala pang kopya ng mga produkto sa device na ito. Buksan muna ang POS habang may internet.";
      return;
    }
    loadErr.value = errMsg(e);
  }
}

// ===== QR / barcode scan (Settings → QR code ng produkto) =====
const route = useRoute();
const router = useRouter();
const qrOn = computed(() => !!settings.value.enableProductQr);
const scanOpen = ref(false);
const scanStatus = ref(null);
const scanToast = ref(null);
let toastTimer = null;
function showScanResult(st) {
  scanStatus.value = st;
  if (scanOpen.value) return;
  scanToast.value = st;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { scanToast.value = null; }, 3000);
}
// Na-scan → idagdag sa order. Accessory na nasa order na → +1 qty.
// Tangke na nasa order na (SWAP/REFILL) → +1 qty; kung hindi, bagong line (default SWAP).
function addScanned(text) {
  if (!qrOn.value) return;
  const p = findByScan(products.value, text);
  if (!p) { showScanResult({ ok: false, text: `Hindi kilala o hindi active ang code: ${parseScan(text)}` }); return; }
  if (isAcc(p)) {
    const a = addAccessory(p);
    showScanResult({ ok: true, text: `+1 ${p.brand} ${p.size} — qty ${a.qty}` });
    return;
  }
  let l = form.lines.find((x) => x.productId === p._id && ["SWAP", "REFILL"].includes(x.lineType));
  if (l) {
    l.qty = Number(l.qty || 0) + 1;
  } else {
    l = form.lines.find((x) => !x.productId);
    if (!l) { l = blankLine(); form.lines.push(l); l = form.lines[form.lines.length - 1]; }
    selectProduct(l, p._id);
  }
  showScanResult({ ok: true, text: `+1 ${p.brand} ${p.size} — qty ${l.qty}` });
}
useScanWedge(addScanned, { enabled: () => qrOn.value });

// Scan button sa loob ng field:
//  - sa field ng tangke → ang na-scan na tangke ang ilalagay sa line na iyon, saka isasara ang scanner
//  - sa field ng accessories → tuloy-tuloy na pagdagdag (bukas pa rin ang scanner)
const scanLine = ref(null);
function openScan(l) {
  scanLine.value = l;
  scanStatus.value = null;
  scanOpen.value = true;
}
function onModalScan(text) {
  const l = scanLine.value;
  const p = l ? findByScan(products.value, text) : null;
  if (l && p && !isAcc(p) && form.lines.includes(l)) {
    selectProduct(l, p._id);
    scanOpen.value = false;
    showScanResult({ ok: true, text: `${p.brand} ${p.size} — napili` });
    return;
  }
  addScanned(text); // accessory (o tangkeng na-scan sa field ng accessories) → karaniwang dagdag
}

onMounted(async () => {
  await loadProducts();
  auth.refreshMe().catch(() => {});
  // Galing sa /scan (phone camera na nag-scan ng QR label)
  if (props.embedded) { if (props.editId) await loadEdit(props.editId); return; }
  if (route.query.edit) await loadEdit(String(route.query.edit));
  const code = route.query.scan;
  if (code) {
    router.replace({ query: { ...route.query, scan: undefined } });
    addScanned(String(code));
  }
});
</script>

<template>
  <div class="pos-container" :class="embedded ? 'pb-1' : 'pb-4'">
    <!-- Top Header -->
    <div v-if="!embedded" class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 pb-2 border-bottom">
      <div class="d-flex align-items-center gap-2">
        <div class="bg-primary text-white rounded-3 d-flex align-items-center justify-content-center shadow-sm" style="width: 40px; height: 40px;">
          <i class="bi bi-cart-check fs-5"></i>
        </div>
        <div>
          <h5 class="fw-bold mb-0 text-dark">Daily Sales (POS)</h5>
          <small class="text-muted">Refill · Swap · New Set · Borrow · Return · Accessories<template v-if="settings.enableInstallment"> · Hulugan</template></small>
        </div>
      </div>
      <div class="d-flex gap-2 align-items-center flex-wrap justify-content-end">
        <div v-if="auth.isAdmin && !isOffline && !editSale" class="d-flex align-items-center gap-1" title="ADMIN: pwedeng i-backdate hanggang 31 araw">
          <label for="pos-sale-day" class="small fw-semibold text-muted text-nowrap mb-0"><i class="bi bi-calendar-event me-1"></i>Petsa ng benta</label>
          <input id="pos-sale-day" type="date" class="form-control form-control-sm" :class="{ 'border-warning bg-warning-subtle fw-semibold': isBackdated }"
            style="width: 150px" :min="minDay" :max="todayDay" :value="saleDay" @change="setSaleDay($event.target.value)" />
        </div>
        <button type="button" class="btn-3d btn-3d-light btn-sm px-3" @click="reset" title="I-clear ang form">
          <i class="bi bi-arrow-counterclockwise me-1"></i>Clear
        </button>
        <router-link to="/sales" class="btn btn-outline-secondary btn-sm">
          <i class="bi bi-receipt me-1"></i>Sales Record
        </router-link>
      </div>
    </div>

    <!-- Edit ng benta -->
    <div v-if="editErr" class="alert alert-danger d-flex align-items-center py-2 small shadow-sm">
      <i class="bi bi-exclamation-octagon-fill me-2 fs-6"></i><div>{{ editErr }}</div>
    </div>
    <div v-if="editSale" class="alert alert-primary d-flex align-items-center justify-content-between flex-wrap gap-2 py-2 small shadow-sm">
      <span><i class="bi bi-pencil-square me-2"></i><b>Ine-edit ang Benta {{ saleNoLabel(editSale.saleNo) }}</b>
        ({{ fmtBizDay(editSale.businessDay, true) }} · {{ editSale.customerName }} · {{ formatPeso(editSale.amountDue) }}).
        Pagka-save, mavo-void ang luma at papalitan ng bagong benta sa <b>parehong petsa at oras</b> (hindi ito nababago). Nakakabit ang dalawa sa Sales Record.</span>
      <button type="button" class="btn btn-sm btn-outline-dark" @click="cancelEdit">Huwag na</button>
    </div>

    <!-- Backdate -->
    <div v-if="isBackdated && !editSale" class="alert alert-warning d-flex align-items-center justify-content-between flex-wrap gap-2 py-2 small shadow-sm">
      <span><i class="bi bi-calendar-event me-2"></i><b>Backdated:</b> itatala ang benta sa <b>{{ fmtBizDay(saleDay, true) }}</b> (presyo, kaha, at reports ng araw na iyon). May tatak itong "Backdated" sa Audit.</span>
      <button type="button" class="btn btn-sm btn-outline-dark" @click="setSaleDay(todayDay)">Ibalik sa ngayon</button>
    </div>

    <!-- Offline -->
    <div v-if="isOffline" class="alert alert-warning d-flex align-items-start py-2 small shadow-sm" role="status">
      <i class="bi bi-wifi-off me-2 fs-5"></i>
      <div><b>Offline.</b> Gumagana pa rin ang POS: ise-save sa device ang benta at kusang ipapadala pagbalik ng internet<span v-if="offline.pending"> ({{ offline.pending }} naghihintay)</span>.
        Refill, Swap, New Set, Borrow at Accessories lang muna; hindi pa pwede ang Return, Hulugan, Delivery at bagong customer.</div>
    </div>

    <!-- Alerts -->
    <div v-if="loadErr" class="alert alert-danger d-flex align-items-center py-2 small shadow-sm">
      <i class="bi bi-exclamation-octagon-fill me-2 fs-6"></i>
      <div>{{ loadErr }}</div>
    </div>
    <div v-else-if="!products.length" class="alert alert-info d-flex align-items-center py-2 small shadow-sm">
      <i class="bi bi-info-circle-fill me-2 fs-6"></i>
      <div>Wala pang active na product. Kailangan munang mag-setup ang admin sa <strong>Products &amp; Pricing</strong>.</div>
    </div>

    <div class="row g-3 align-items-start">
      <!-- ================= KALIWA: Customer, Delivery & Items ================= -->
      <div class="col-12 col-lg-7">

        <!-- Customer Selection Card -->
        <div class="card border shadow-sm mb-3 rounded-3">
          <div class="card-body p-3">
            <div class="d-flex align-items-center justify-content-between mb-2">
              <label class="form-label small fw-bold text-uppercase text-muted mb-0">
                <i class="bi bi-person-circle me-1 text-primary"></i>Customer Details
              </label>
              <span v-if="form.customer" class="badge bg-success-subtle text-success border border-success-subtle">
                <i class="bi bi-check-circle-fill me-1"></i>Suki / Registered
              </span>
              <span v-else class="badge bg-light text-secondary border">Walk-in Customer</span>
            </div>

            <CustomerPicker v-model="form.customer" />

            <div v-if="custDueAlert" class="alert d-flex align-items-start gap-2 py-2 px-3 mt-2 mb-0 small rounded-3" :class="custDueAlert.cls" role="status">
              <i :class="['bi', custDueAlert.icon, 'mt-1']"></i>
              <div>
                <b>{{ custDueAlert.text }}</b>
                <div v-if="custDueAlert.first">Susunod: {{ fmtDueDay(custDueAlert.first.dueDay) }} ({{ dueWhen(custDueAlert.first) }}) · {{ formatPeso(custDueAlert.first.remaining) }} · Benta #{{ String(custDueAlert.first.saleNo).padStart(6, "0") }}</div>
              </div>
            </div>

            <div v-if="prefillInfo" class="alert alert-primary d-flex align-items-start gap-2 py-2 px-3 mt-2 mb-0 small rounded-3">
              <i class="bi bi-magic mt-1"></i>
              <div>
                <strong>Auto-filled</strong> mula sa huling order <strong>#{{ prefillInfo.saleNo }}</strong>
                ({{ new Date(prefillInfo.saleDate).toLocaleDateString("en-PH", { timeZone: "Asia/Manila" }) }}). I-edit na lang kung may pagbabago.
              </div>
            </div>
          </div>
        </div>

        <!-- Delivery Card -->
        <div v-if="settings.enableDelivery && !isOffline" class="card border shadow-sm mb-3 rounded-3" :class="form.delivery.enabled ? 'border-primary' : ''">
          <div class="card-body p-3">
            <div class="d-flex align-items-center justify-content-between">
              <div class="form-check form-switch mb-0">
                <input id="posDelivery" class="form-check-input" type="checkbox" role="switch" :checked="form.delivery.enabled" @change="toggleDelivery" style="cursor: pointer;" />
                <label class="form-check-label fw-bold small text-dark" for="posDelivery" style="cursor: pointer;">
                  <i class="bi bi-truck me-1 text-primary"></i>For Delivery
                </label>
              </div>
              <span v-if="form.delivery.enabled" class="badge bg-primary-subtle text-primary">COD / Rider Assigned</span>
            </div>

            <div v-if="form.delivery.enabled" class="row g-2 mt-2 pt-2 border-top">
              <div v-if="!form.customer" class="col-12">
                <div class="alert alert-warning py-1 px-2 small mb-1 d-flex align-items-center">
                  <i class="bi bi-exclamation-triangle-fill me-2"></i>Pumili muna ng customer para sa delivery.
                </div>
              </div>
              <div class="col-12 col-sm-8">
                <label class="form-label small fw-semibold mb-1 text-muted">Delivery Address <span class="text-danger">*</span></label>
                <input v-model="form.delivery.address" type="text" maxlength="200" class="form-control form-control-sm" placeholder="Kumpletong address..." />
              </div>
              <div class="col-12 col-sm-4">
                <label class="form-label small fw-semibold mb-1 text-muted">Contact Number</label>
                <input v-model="form.delivery.contact" type="tel" maxlength="30" class="form-control form-control-sm" placeholder="09XX..." />
              </div>
              <div class="col-6 col-sm-4">
                <label class="form-label small fw-semibold mb-1 text-muted">Assigned Rider</label>
                <select v-model="form.delivery.riderId" class="form-select form-select-sm">
                  <option value="">— Mamaya na —</option>
                  <option v-for="r in riders" :key="r._id" :value="r._id">{{ r.fullName || r.username }} ({{ r.open }})</option>
                </select>
              </div>
              <div v-if="settings.enableScheduledDelivery" class="col-6 col-sm-4">
                <label class="form-label small fw-semibold mb-1 text-muted">Schedule</label>
                <input v-model="form.delivery.scheduledAt" type="datetime-local" class="form-control form-control-sm" />
              </div>
              <div class="col-12 col-sm">
                <label class="form-label small fw-semibold mb-1 text-muted">Note sa Rider</label>
                <input v-model="form.delivery.notes" type="text" maxlength="200" class="form-control form-control-sm" placeholder="Landmark / instruction..." />
              </div>
            </div>
          </div>
        </div>

        <!-- Line Items Section -->
        <div class="d-flex align-items-center justify-content-between mb-2">
          <span class="small fw-bold text-uppercase text-muted"><i class="bi bi-box-seam me-1 text-primary"></i>Mga Item ({{ filledCount }})</span>
        </div>

        <!-- ===== LPG Tanks ===== -->
        <div v-if="tanks.length || !accessories.length">
        <div class="small fw-bold text-secondary mb-2"><i class="bi bi-fire me-1 text-danger"></i>LPG Tanks</div>
        <div v-for="({ l, i }, n) in tankLines" :key="l.uid" class="card border shadow-sm mb-3 rounded-3 line-item-card">
          <div class="card-body p-3">
            <!-- Line Header: 3D Transaction Type Buttons + Delete -->
            <div class="d-flex align-items-start justify-content-between gap-2 mb-3 pb-2 border-bottom">
              <div class="d-flex align-items-center gap-2 flex-wrap flex-grow-1">
                <span class="badge bg-light text-dark border py-2 px-2">#{{ n + 1 }}</span>

                <div class="mode-3d-row" role="group" :aria-label="`Uri ng tangke ${n + 1}`">
                  <button
                    v-for="t in TANK_TYPES"
                    :key="t"
                    type="button"
                    class="mode-3d-btn"
                    :class="[
                      LINE_META[t]?.theme || 'mode-swap',
                      { 'is-active': l.lineType === t }
                    ]"
                    :disabled="!typesFor(l).includes(t)"
                    @click="l.lineType = t; onProductOrType(l)"
                  >
                    <span class="mode-3d-top">
                      <i class="bi" :class="LINE_META[t]?.icon || 'bi-tag'"></i>
                      <span>{{ LINE_LABEL[t] }}</span>
                    </span>
                    <span class="mode-3d-hint">{{ LINE_META[t]?.hint || '' }}</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                class="btn btn-sm btn-outline-danger border-0 px-2"
                :aria-label="`Tanggalin ang tangke ${n + 1}`"
                title="Tanggalin ang item"
                @click="removeLine(i)"
              >
                <i class="bi bi-trash3"></i>
              </button>
            </div>

            <!-- Tangke: dropdown na may suggestions (+ Scan kapag naka-ON ang QR) -->
            <div class="mb-3">
              <label class="form-label small fw-bold text-muted mb-1" :for="`tank${l.uid}`">Tangke</label>
              <ProductSearch
                v-if="tanks.length"
                :input-id="`tank${l.uid}`"
                :items="tanks"
                :selected="productById(l.productId) || null"
                :price-of="(p) => tilePriceOf(l, p)"
                :scan="qrOn"
                placeholder="Piliin o i-type ang tangke (hal. petron 11)…"
                @pick="(p) => selectProduct(l, p._id)"
                @scan="openScan(l)"
              />
              <div v-else class="small text-muted">Wala pang LPG tank na produkto.</div>
            </div>

            <!-- Qty & Price Override -->
            <div class="row g-2 align-items-end pt-2 border-top">
              <div class="col-4 col-sm-3">
                <label class="form-label small fw-semibold mb-1 text-muted">Dami (Qty)</label>
                <div class="input-group input-group-sm">
                  <button
                    type="button"
                    class="btn btn-outline-secondary px-2 fw-bold"
                    :disabled="l.lineType === 'INSTALLMENT' || Number(l.qty) <= 1"
                    @click="l.qty = Math.max(1, Number(l.qty || 1) - 1)"
                  >−</button>
                  <input
                    v-model.number="l.qty"
                    type="number"
                    min="1"
                    step="1"
                    class="form-control form-control-sm text-center fw-bold px-1"
                    :disabled="l.lineType === 'INSTALLMENT'"
                  />
                  <button
                    type="button"
                    class="btn btn-outline-secondary px-2 fw-bold"
                    :disabled="l.lineType === 'INSTALLMENT'"
                    @click="l.qty = Number(l.qty || 0) + 1"
                  >+</button>
                </div>
              </div>

              <div v-if="l.lineType !== 'RETURN'" class="col-8 col-sm-9">
                <label class="form-label small fw-semibold mb-1 text-muted d-flex justify-content-between">
                  <span>Presyo / pc (Custom o List)</span>
                  <span v-if="l.productId" class="text-primary fw-normal">List: {{ formatPeso(listPriceOf(l)) }}</span>
                </label>
                <div class="input-group input-group-sm">
                  <span class="input-group-text bg-light">₱</span>
                  <input
                    v-model="l.unitPrice"
                    type="number"
                    min="0"
                    step="0.01"
                    class="form-control fw-semibold"
                    :class="{ 'bg-warning-subtle border-warning': belowList(l) && !l.autoDisc }"
                    :placeholder="l.productId ? String(listPriceOf(l)) : '0.00'"
                    @input="l.autoDisc = false"
                  />
                  <button
                    v-if="l.unitPrice !== ''"
                    type="button"
                    class="btn btn-outline-secondary"
                    title="Ibalik sa default list price"
                    @click="useListPrice(l)"
                  >
                    Reset
                  </button>
                </div>
              </div>

              <div v-else class="col-8 col-sm-9">
                <label class="form-label small fw-semibold mb-1 text-muted">Kondisyon ng Tangke</label>
                <select v-model="l.returnCondition" class="form-select form-select-sm">
                  <option value="EMPTY">Empty (Walang laman)</option>
                  <option value="FULL">Full (May laman)</option>
                </select>
              </div>
            </div>

            <!-- Below List Price Warning -->
            <div v-if="l.autoDisc && setDisc(l) > 0" class="small text-success-emphasis mt-2">
              <i class="bi bi-tags-fill me-1"></i>Discount ni {{ form.customer.name }}: <strong>−{{ formatPeso(setDisc(l)) }}</strong> kada tangke. Palitan ang presyo kung may bagong usapan.
            </div>
            <div v-else-if="belowList(l)" class="alert alert-warning py-1 px-2 small mt-2 mb-0 d-flex align-items-center justify-content-between">
              <span><i class="bi bi-exclamation-triangle-fill me-1"></i>Mas mababa sa list price ({{ formatPeso(listPriceOf(l)) }}).</span>
              <button type="button" class="btn btn-link btn-sm p-0 fw-semibold text-decoration-none" @click="useListPrice(l)">Ibalik sa list price</button>
            </div>

            <!-- Binago ang presyo ng customer → bagong discount niya -->
            <div v-if="discChanged(l)" class="border border-primary-subtle rounded-3 px-2 py-1 small mt-2">
              <div class="form-check mb-0">
                <input :id="`sd${l.uid}`" v-model="l.saveDisc" class="form-check-input" type="checkbox" />
                <label class="form-check-label" :for="`sd${l.uid}`">
                  I-save bilang bagong discount ni {{ form.customer.name }}:
                  <strong>{{ lineDisc(l) > 0 ? `−${formatPeso(lineDisc(l))} kada tangke` : "walang discount" }}</strong>
                  <span class="text-muted"> (dati: {{ setDisc(l) > 0 ? `−${formatPeso(setDisc(l))}` : "wala" }})</span>
                </label>
              </div>
              <button v-if="setDisc(l) > 0" type="button" class="btn btn-link btn-sm p-0" @click="useSetDiscount(l)">Ibalik sa −{{ formatPeso(setDisc(l)) }}</button>
            </div>

            <!-- Conditional Sub-panels (SWAP, BORROW, INSTALLMENT, RETURN) -->
            <!-- REFILL: paalala na parehong brand ang empty -->
            <div v-if="l.lineType === 'REFILL' && productById(l.productId)" class="small text-muted mt-2">
              <i class="bi bi-arrow-repeat me-1 text-primary"></i>Empty na <strong>{{ productById(l.productId).brand }} {{ productById(l.productId).size }}</strong> ng customer → full na {{ productById(l.productId).brand }} namin.
            </div>

            <!-- SWAP: ibang brand ang empty ng customer (parehong size) -->
            <div v-if="l.lineType === 'SWAP' && productById(l.productId)" class="bg-light rounded-3 p-2 mt-2 border">
              <div class="row g-2">
                <div class="col-12 col-sm-7">
                  <label class="form-label small fw-semibold mb-1 text-muted" :for="`emp${l.uid}`">Empty na dala ng customer (ibang brand)</label>
                  <select :id="`emp${l.uid}`" v-model="l.emptyProductId" class="form-select form-select-sm" :class="{ 'is-invalid': !l.emptyProductId }">
                    <option value="" disabled>— Piliin ang brand ng empty —</option>
                    <option v-for="p in emptyOptions(l)" :key="p._id" :value="p._id">{{ p.brand }} {{ p.size }}</option>
                  </select>
                  <div v-if="!l.emptyProductId" class="invalid-feedback d-block">Piliin kung anong brand ang empty na dala ng customer.</div>
                </div>
                <div v-if="isCross(l)" class="col-12 col-sm-5">
                  <label class="form-label small fw-semibold mb-1 text-muted">Cross-brand Swap Fee / pc</label>
                  <div class="input-group input-group-sm">
                    <span class="input-group-text">₱</span>
                    <input v-model="l.swapFee" type="number" min="0" step="0.01" class="form-control" :placeholder="String(settings.crossBrandSwapFee || 0)" />
                  </div>
                </div>
              </div>
            </div>

            <div v-if="l.lineType === 'BORROW' && productById(l.productId)" class="bg-info-subtle bg-opacity-50 rounded-3 p-2 mt-2 border border-info-subtle">
              <div class="row g-2 align-items-center">
                <div class="col-6 col-sm-4">
                  <label class="form-label small fw-semibold mb-1 text-dark" :for="`dep${l.uid}`">Deposit / pc</label>
                  <div class="input-group input-group-sm">
                    <span class="input-group-text">₱</span>
                    <input :id="`dep${l.uid}`" v-model="l.depositAmount" type="number" min="0" step="0.01" class="form-control"
                      :placeholder="String(productById(l.productId).depositAmount || 0)" />
                  </div>
                </div>
                <div class="col-12 col-sm-8 small text-dark">
                  <i class="bi bi-shield-check text-info me-1"></i>
                  <template v-if="Number(l.depositAmount === '' ? productById(l.productId).depositAmount : l.depositAmount) > 0">
                    Refundable deposit kapag isinauli ang tangke.
                  </template>
                  <template v-else>
                    Pahiram na <strong>walang deposit</strong> — nakatala pa rin sa account ng customer.
                  </template>
                </div>
              </div>
            </div>

            <div v-if="l.lineType === 'INSTALLMENT' && productById(l.productId)" class="bg-light rounded-3 p-2 mt-2 border">
              <div class="small fw-bold text-primary mb-2"><i class="bi bi-calendar2-check me-1"></i>Hulugang Tangke Details</div>
              <div class="row g-2">
                <div class="col-12 col-sm-4">
                  <label class="form-label small fw-semibold mb-1 text-muted" :for="`ip${l.uid}`">Presyo ng tangke</label>
                  <div class="input-group input-group-sm">
                    <span class="input-group-text">₱</span>
                    <input :id="`ip${l.uid}`" v-model="l.inst.totalPrice" type="number" min="0" step="0.01" class="form-control" :placeholder="String(tankCashPrice(productById(l.productId)))" />
                  </div>
                  <div class="form-text small mt-1">
                    Cash: {{ formatPeso(tankCashPrice(productById(l.productId))) }}
                    <span v-if="instTotal(l) > tankCashPrice(productById(l.productId))" class="text-warning-emphasis fw-medium">
                      (+{{ formatPeso(instTotal(l) - tankCashPrice(productById(l.productId))) }})
                    </span>
                  </div>
                </div>
                <div class="col-6 col-sm-4">
                  <label class="form-label small fw-semibold mb-1 text-muted" :for="`id${l.uid}`">Downpayment</label>
                  <div class="input-group input-group-sm">
                    <span class="input-group-text">₱</span>
                    <input :id="`id${l.uid}`" v-model="l.inst.downpayment" type="number" min="0" step="0.01" class="form-control" placeholder="0" />
                  </div>
                </div>
                <div class="col-6 col-sm-4">
                  <label class="form-label small fw-semibold mb-1 text-muted" :for="`im${l.uid}`">Ilang buwan</label>
                  <input :id="`im${l.uid}`" v-model="l.inst.months" type="number" min="1" max="24" step="1" class="form-control form-control-sm" :placeholder="String(settings.installmentMonths || 6)" />
                </div>
              </div>
              <div class="alert alert-secondary py-1 px-2 small mt-2 mb-0">
                Hulog: <strong>≈ {{ formatPeso(instMonthly(l)) }} / buwan</strong> × {{ instMonths(l) }} mos.
                Ang gas ({{ formatPeso(listPriceOf(l)) }}) at downpayment ay babayaran ngayon.
              </div>
            </div>

            <div v-if="l.lineType === 'RETURN' && l.productId" class="small text-muted mt-2 pt-1 border-top">
              <i class="bi bi-info-circle me-1"></i>Hawak ng customer: <strong>{{ heldOf(l.productId) }}</strong> — ire-refund ang aktwal na deposit na ibinayad nila.
            </div>
          </div>
        </div>

        <button type="button" class="btn-3d btn-3d-outline w-100 py-2 fw-semibold rounded-3 mt-1" @click="addLine">
          <i class="bi bi-plus-circle me-1"></i>Magdagdag ng Tangke
        </button>
        </div>

        <!-- ===== Accessories: search na may suggestions (hindi na button bawat isa) ===== -->
        <div v-if="accessories.length" class="card border shadow-sm rounded-3 mt-3 acc-card">
          <div class="card-body p-3">
            <div class="d-flex align-items-center justify-content-between mb-2">
              <label class="small fw-bold text-secondary mb-0" for="accSearch"><i class="bi bi-tools me-1"></i>Accessories</label>
              <span class="small text-muted">{{ accessories.length }} item</span>
            </div>
            <ProductSearch input-id="accSearch" :items="accessories" :scan="qrOn" placeholder="I-type ang accessory (hal. hose, regulator)…"
              @pick="addAccessory" @scan="openScan(null)" />

            <div v-if="accLines.length" class="mt-3">
              <div v-for="({ l, i }) in accLines" :key="l.uid" class="acc-line">
                <div class="d-flex align-items-center gap-2 flex-wrap">
                  <div class="flex-grow-1 acc-name">
                    <div class="fw-semibold text-truncate">{{ productById(l.productId)?.brand }} {{ productById(l.productId)?.size }}</div>
                    <div class="small text-muted">
                      List: {{ formatPeso(listPriceOf(l)) }}
                      <span v-if="productById(l.productId)?.code" class="font-monospace">· {{ productById(l.productId).code }}</span>
                    </div>
                  </div>
                  <div class="input-group input-group-sm acc-qty">
                    <button type="button" class="btn btn-outline-secondary px-2 fw-bold" :disabled="Number(l.qty) <= 1"
                      :aria-label="`Bawasan ang ${productById(l.productId)?.brand}`" @click="l.qty = Math.max(1, Number(l.qty || 1) - 1)">−</button>
                    <input v-model.number="l.qty" type="number" min="1" step="1" class="form-control text-center fw-bold px-1"
                      :aria-label="`Dami ng ${productById(l.productId)?.brand}`" />
                    <button type="button" class="btn btn-outline-secondary px-2 fw-bold"
                      :aria-label="`Dagdagan ang ${productById(l.productId)?.brand}`" @click="l.qty = Number(l.qty || 0) + 1">+</button>
                  </div>
                  <div class="input-group input-group-sm acc-price">
                    <span class="input-group-text bg-light">₱</span>
                    <input v-model="l.unitPrice" type="number" min="0" step="0.01" class="form-control fw-semibold"
                      :class="{ 'bg-warning-subtle border-warning': belowList(l) }" :placeholder="String(listPriceOf(l))"
                      :aria-label="`Presyo ng ${productById(l.productId)?.brand}`" />
                  </div>
                  <button type="button" class="btn btn-sm btn-outline-danger border-0 px-2" title="Tanggalin"
                    :aria-label="`Tanggalin ang ${productById(l.productId)?.brand}`" @click="removeLine(i)">
                    <i class="bi bi-trash3"></i>
                  </button>
                </div>
                <div v-if="belowList(l)" class="small text-warning-emphasis mt-1">
                  <i class="bi bi-exclamation-triangle-fill me-1"></i>Mas mababa sa list price.
                  <button type="button" class="btn btn-link btn-sm p-0 align-baseline" @click="useListPrice(l)">Ibalik</button>
                </div>
              </div>
            </div>
            <div v-else class="small text-muted mt-2">Wala pang accessory sa order.</div>
          </div>
        </div>
      </div>

      <!-- ================= KANAN: Order Summary & Payment ================= -->
      <div class="col-12 col-lg-5">
        <div class="card border shadow-sm sticky-lg-top rounded-3" style="top: 1rem;">
          <div class="card-header bg-white py-3 border-bottom d-flex align-items-center justify-content-between">
            <h6 class="fw-bold mb-0 text-dark"><i class="bi bi-receipt-cutoff me-2 text-primary"></i>Buod ng Benta</h6>
            <span v-if="quoting" class="spinner-border spinner-border-sm text-primary" role="status"></span>
          </div>

          <div class="card-body p-3">
            <div v-if="quoteErr" class="alert alert-warning py-2 px-3 small mb-3">
              <i class="bi bi-exclamation-circle me-1"></i>{{ quoteErr }}
            </div>

            <!-- Adjustments: Discount & Delivery Fee -->
            <div class="bg-light rounded-3 p-2 mb-3 border">
              <div class="row g-2">
                <div class="col-5">
                  <label class="form-label small fw-semibold mb-1 text-muted">Discount</label>
                  <div class="input-group input-group-sm">
                    <span class="input-group-text">₱</span>
                    <input v-model="form.discount" type="number" min="0" step="0.01" class="form-control" placeholder="0" />
                  </div>
                </div>
                <div class="col-7">
                  <label class="form-label small fw-semibold mb-1 text-muted">Dahilan ng Discount</label>
                  <input v-model="form.discountReason" type="text" maxlength="120" class="form-control form-control-sm" placeholder="Optional..." :disabled="!Number(form.discount)" />
                </div>
                <div v-if="settings.enableDelivery" class="col-12">
                  <label class="form-label small fw-semibold mb-1 text-muted">Delivery Fee</label>
                  <div class="input-group input-group-sm">
                    <span class="input-group-text">₱</span>
                    <input v-model="form.deliveryFee" type="number" min="0" step="0.01" class="form-control" placeholder="0" />
                  </div>
                </div>
              </div>
            </div>

            <!-- Breakdown -->
            <template v-if="quote">
              <div v-if="quote.shortages.length" class="alert alert-warning py-2 px-3 small mb-3">
                <div class="fw-bold"><i class="bi bi-exclamation-triangle-fill me-1"></i>Wala nang sapat na stock na naka-record:</div>
                <div v-for="s in quote.shortages" :key="s.product" class="mt-1">
                  • {{ s.label }}: <strong>{{ s.available }}</strong> sa system (ibebenta: {{ s.needed }}) → magiging <strong class="text-danger">{{ s.available - s.needed }}</strong>
                </div>
                <div class="mt-1 text-muted">Puwedeng ituloy ang benta. I-input ang Purchase Order / Tanggap ng Stock para maitama.</div>
              </div>

              <div class="small mb-3">
                <div v-if="quote.gasTotal || !quote.accessoryTotal" class="d-flex justify-content-between py-1">
                  <span class="text-muted">Gas / New Set</span>
                  <span class="fw-medium">{{ formatPeso(quote.gasTotal) }}</span>
                </div>
                <div v-if="quote.accessoryTotal" class="d-flex justify-content-between py-1">
                  <span class="text-muted">Accessories</span>
                  <span class="fw-medium">{{ formatPeso(quote.accessoryTotal) }}</span>
                </div>
                <div v-if="quote.installmentDownTotal" class="d-flex justify-content-between py-1">
                  <span class="text-muted">Downpayment ng tangke</span>
                  <span class="fw-medium">{{ formatPeso(quote.installmentDownTotal) }}</span>
                </div>
                <div v-if="quote.swapFeeTotal" class="d-flex justify-content-between py-1">
                  <span class="text-muted">Cross-brand Swap Fee</span>
                  <span class="fw-medium">{{ formatPeso(quote.swapFeeTotal) }}</span>
                </div>
                <div v-if="quote.depositTotal" class="d-flex justify-content-between py-1">
                  <span class="text-muted">Cylinder Deposit</span>
                  <span class="fw-medium">{{ formatPeso(quote.depositTotal) }}</span>
                </div>
                <div v-if="quote.deliveryFee" class="d-flex justify-content-between py-1">
                  <span class="text-muted">Delivery Fee</span>
                  <span class="fw-medium">{{ formatPeso(quote.deliveryFee) }}</span>
                </div>
                <div v-if="quote.discount" class="d-flex justify-content-between py-1 text-success">
                  <span>Discount</span>
                  <span class="fw-semibold">−{{ formatPeso(quote.discount) }}</span>
                </div>

                <div class="d-flex justify-content-between fw-bold border-top pt-2 mt-1 text-dark">
                  <span>Kabuuan (Charges)</span>
                  <span>{{ formatPeso(quote.chargesTotal) }}</span>
                </div>

                <template v-if="quote.refundTotal">
                  <div class="d-flex justify-content-between text-info-emphasis pt-1 mt-1 border-top">
                    <span>Deposit Refund</span>
                    <span class="fw-medium">{{ formatPeso(quote.refundTotal) }}</span>
                  </div>
                  <div v-if="quote.refundToDebt" class="d-flex justify-content-between text-muted ps-2">
                    <span>↳ Ibinawas sa utang</span>
                    <span>{{ formatPeso(quote.refundToDebt) }}</span>
                  </div>
                  <div v-if="quote.refundToCharges" class="d-flex justify-content-between text-muted ps-2">
                    <span>↳ Pambayad sa benta</span>
                    <span>{{ formatPeso(quote.refundToCharges) }}</span>
                  </div>
                  <div v-if="quote.cashRefund" class="d-flex justify-content-between fw-bold text-danger ps-2 mt-1">
                    <span>↳ IBALIK NA CASH</span>
                    <span>{{ formatPeso(quote.cashRefund) }}</span>
                  </div>
                </template>
              </div>

              <!-- Grand Total Box -->
              <div class="bg-primary text-white rounded-3 p-3 mb-3 shadow-sm d-flex justify-content-between align-items-center">
                <div>
                  <div class="small text-uppercase opacity-75 fw-semibold">Total na Babayaran</div>
                  <div v-if="form.paymentMode === 'COD'" class="small badge bg-white text-primary mt-1">Cash on Delivery</div>
                </div>
                <div class="fs-2 fw-bold">{{ formatPeso(quote.amountDue) }}</div>
              </div>

              <!-- Payment Controls -->
              <template v-if="quote.amountDue > 0">
                <label class="form-label small fw-bold text-uppercase text-muted mb-1">Status ng Bayad</label>
                <div class="btn-group btn-group-sm w-100 mb-2">
                  <button v-if="form.delivery.enabled && !hasInstallment" type="button" class="btn fw-semibold" :class="form.paymentMode === 'COD' ? 'btn-primary' : 'btn-outline-primary'" @click="form.paymentMode = 'COD'">COD</button>
                  <button type="button" class="btn fw-semibold" :class="form.paymentMode === 'PAID' ? 'btn-success' : 'btn-outline-success'" @click="form.paymentMode = 'PAID'">Bayad (Full)</button>
                  <button type="button" class="btn fw-semibold" :disabled="!canCredit" :class="form.paymentMode === 'CREDIT' ? 'btn-danger' : 'btn-outline-danger'" @click="form.paymentMode = 'CREDIT'">Utang</button>
                  <button type="button" class="btn fw-semibold" :class="isSplit ? 'btn-warning' : 'btn-outline-warning'" title="Hatiin ang bayad: cash, GCash, bank, at utang" @click="form.paymentMode = 'SPLIT'">Split</button>
                </div>

                <div v-if="hasInstallment" class="form-text small text-muted mb-2">Sa hulugan, bayad nang buo ngayon ang gas at downpayment.</div>
                <div v-else-if="!canCredit && settings.enableCredit" class="form-text small text-muted mb-2">Pumili ng customer sa itaas para ma-enable ang Utang.</div>

                <div v-if="form.paymentMode === 'COD'" class="alert alert-primary py-2 px-3 small mb-2">
                  <i class="bi bi-truck me-1"></i>Kokolektahin ng rider pag-deliver: <strong>{{ formatPeso(quote.amountDue) }}</strong>
                </div>

                <!-- Split payment: halaga kada paraan; ang kulang ay utang -->
                <div v-if="isSplit" class="border rounded-3 p-2 mb-2">
                  <div class="small text-muted mb-2">Ilagay kung magkano ang bayad sa bawat paraan.<template v-if="canCredit"> Ang kulang ay magiging utang.</template></div>
                  <div v-for="r in SPLIT_ROWS" :key="r.key" class="mb-2">
                    <div class="input-group input-group-sm">
                      <label :for="`split-${r.key}`" class="input-group-text split-label"><i :class="['bi', r.icon, 'me-1']"></i>{{ r.label }}</label>
                      <input :id="`split-${r.key}`" v-model="form.split[r.key]" type="number" min="0" step="0.01" class="form-control fw-bold" placeholder="0.00" />
                      <button type="button" class="btn btn-outline-secondary" :disabled="splitRest(r.key) === cents(form.split[r.key])" :aria-label="`Ilagay ang natitira sa ${r.label}`" @click="fillRest(r.key)">Natitira</button>
                    </div>
                    <input v-if="r.ref && cents(form.split[r.key]) > 0" v-model="form.split[r.ref]" type="text" maxlength="60" class="form-control form-control-sm mt-1" :placeholder="`${r.label} Reference No.`" :aria-label="`${r.label} Reference No.`" />
                  </div>
                  <div v-if="splitErr" class="small fw-semibold" :class="splitSum ? 'text-danger' : 'text-muted'">{{ splitErr }}</div>
                  <div v-else class="small fw-semibold text-success"><i class="bi bi-check-circle me-1"></i>Bayad ngayon: {{ formatPeso(paidNow / 100) }}</div>
                </div>

                <div v-if="form.paymentMode === 'PAID'" class="mb-2">
                  <label class="form-label small fw-bold text-uppercase text-muted mb-1">Paraan ng Bayad</label>
                  <div class="d-flex gap-2 align-items-center">
                    <div class="btn-group btn-group-sm" role="group" aria-label="Paraan ng bayad">
                      <button
                        v-for="m in [['CASH', 'Cash'], ['GCASH', 'GCash'], ['BANK', 'Bank']]"
                        :key="m[0]"
                        type="button"
                        class="btn fw-medium"
                        :class="form.paymentMethod === m[0] ? 'btn-dark' : 'btn-outline-secondary'"
                        @click="form.paymentMethod = m[0]"
                      >
                        {{ m[1] }}
                      </button>
                    </div>
                    <input v-if="form.paymentMethod !== 'CASH'" v-model="form.paymentRefNo" type="text" maxlength="60" class="form-control form-control-sm" placeholder="Reference No." />
                  </div>
                </div>

                <!-- Cash Tendered -->
                <div class="row g-2 mb-2">
                  <div v-if="cashPart !== null" class="col-12">
                    <label class="form-label small fw-semibold mb-1 text-muted">Cash na Inabot</label>
                    <div class="input-group input-group-sm">
                      <span class="input-group-text">₱</span>
                      <input v-model="form.cashTendered" type="number" min="0" step="0.01" class="form-control form-control-lg fw-bold" placeholder="0.00" />
                    </div>
                    <!-- Quick Cash 3D Buttons -->
                    <div class="d-flex gap-1 mt-2 flex-wrap">
                      <button type="button" class="btn-3d btn-3d-light btn-sm py-1 px-2" @click="setExactCash">Eksakto</button>
                      <button type="button" class="btn-3d btn-3d-light btn-sm py-1 px-2" @click="addCash(100)">+100</button>
                      <button type="button" class="btn-3d btn-3d-light btn-sm py-1 px-2" @click="addCash(500)">+500</button>
                      <button type="button" class="btn-3d btn-3d-light btn-sm py-1 px-2" @click="addCash(1000)">+1000</button>
                    </div>
                  </div>
                </div>

                <!-- Sukli / Utang Callout -->
                <div v-if="(utangNow > 0 && !splitErr) || sukli !== null" class="rounded-3 p-2 mb-2 border" :class="(sukli !== null && sukli < 0) || (utangNow > 0 && !splitErr) ? 'bg-danger-subtle border-danger-subtle' : 'bg-success-subtle border-success-subtle'">
                  <div v-if="utangNow > 0 && !splitErr" class="d-flex justify-content-between align-items-center text-danger fw-bold">
                    <span class="small">Magiging Utang:</span>
                    <span class="fs-5">{{ formatPeso(utangNow) }}</span>
                  </div>
                  <div v-if="sukli !== null" class="d-flex justify-content-between align-items-center fw-bold" :class="sukli < 0 ? 'text-danger' : 'text-success'">
                    <span class="small">{{ sukli < 0 ? "Kulang ang Cash:" : "Sukli ng Customer:" }}</span>
                    <span class="fs-5">{{ formatPeso(Math.abs(sukli)) }}</span>
                  </div>
                </div>

                <DueScheduleEditor v-if="showDue" v-model="dueRows" :total="utangNow" :start-day="saleDay" :error="dueErr" />
              </template>
            </template>

            <!-- Empty Quote State -->
            <div v-else-if="!quoteErr" class="text-center py-4 px-2 bg-light rounded-3 border border-dashed mb-3">
              <i class="bi bi-cart3 fs-2 text-muted d-block mb-1"></i>
              <span class="text-muted small">Pumili ng product sa kaliwa para makita ang kwenta.</span>
            </div>

            <!-- Notes & 3D Submit -->
            <div class="mb-2">
              <input v-model="form.notes" type="text" maxlength="300" class="form-control form-control-sm" placeholder="Remarks / Note sa resibo (optional)..." />
            </div>

            <div v-if="editSale" class="mb-2">
              <label for="pos-edit-reason" class="form-label small fw-semibold mb-1">Dahilan ng pag-edit <span class="text-danger">*</span></label>
              <input id="pos-edit-reason" v-model="editReason" type="text" maxlength="200" class="form-control form-control-sm" :class="{ 'is-invalid': editReason && editBlocked }" placeholder="hal. Mali ang dami / Ibang customer pala" />
            </div>

            <div v-if="saveErr" class="alert alert-danger py-2 px-3 small mb-2">
              <i class="bi bi-exclamation-triangle-fill me-1"></i>{{ saveErr }}
            </div>

            <button
              type="button"
              class="btn-3d btn-3d-primary w-100 py-2 fw-bold d-flex align-items-center justify-content-center gap-2"
              :disabled="saving || !quote || (sukli !== null && sukli < 0) || !!splitErr || !!dueErr || editBlocked"
              @click="save()"
            >
              <span v-if="saving" class="spinner-border spinner-border-sm"></span>
              <i v-else class="bi bi-check-circle-fill"></i>
              <span>{{ editSale ? `I-save ang Edit (palitan ang ${saleNoLabel(editSale.saleNo)})` : "I-save ang Benta" }}</span>
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Modal: Kulang na Stock Verification -->

    <ReceiptModal v-if="receipt" :sale="receipt" primary-label="Bagong Benta" @primary="reset" @close="reset" />
    <ScanModal v-if="scanOpen" :title="scanLine ? 'Scan → piliin ang tangke' : 'Scan → idagdag sa order'" :status="scanStatus"
      @scan="onModalScan" @close="scanOpen = false" />
    <div v-if="scanToast" class="scan-toast alert shadow py-2 px-3 small mb-0" :class="scanToast.ok ? 'alert-success' : 'alert-danger'" role="status">
      <i :class="['bi', scanToast.ok ? 'bi-upc-scan' : 'bi-x-circle-fill', 'me-1']"></i>{{ scanToast.text }}
    </div>
  </div>
</template>

<style scoped>
.split-label { width: 5.5rem; }
.scan-toast {
  position: fixed;
  left: 50%;
  bottom: 1.25rem;
  transform: translateX(-50%);
  z-index: 1080;
  max-width: 90vw;
}
.border-dashed {
  border-style: dashed !important;
}
.line-item-card {
  transition: border-color 0.15s ease-in-out, box-shadow 0.15s ease-in-out;
}
.line-item-card:hover {
  border-color: #adb5bd !important;
}

/* ===== 3D Transaction Mode Buttons ===== */
.mode-3d-row {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
}

.mode-3d-btn {
  display: inline-flex;
  flex-direction: column;
  align-items: flex-start;
  padding: 5px 10px;
  border-radius: 9px;
  border: 1px solid #cbd5e1;
  background: linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%);
  box-shadow:
    0 3px 0 #cbd5e1,
    0 4px 8px rgba(15, 23, 42, 0.06),
    inset 0 1px 0 rgba(255, 255, 255, 0.9);
  color: #334155;
  cursor: pointer;
  user-select: none;
  transition: transform 0.08s ease, box-shadow 0.08s ease, background 0.12s ease, color 0.12s ease, border-color 0.12s ease;
}

.mode-3d-btn:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow:
    0 4px 0 #94a3b8,
    0 6px 10px rgba(15, 23, 42, 0.1),
    inset 0 1px 0 #ffffff;
}

.mode-3d-btn:active:not(:disabled) {
  transform: translateY(2px);
  box-shadow: 0 1px 0 #94a3b8;
}

.mode-3d-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
  box-shadow: none;
  background: #f8fafc;
}

.mode-3d-top {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 0.76rem;
  font-weight: 700;
  line-height: 1.1;
}

.mode-3d-hint {
  font-size: 0.65rem;
  line-height: 1.1;
  margin-top: 2px;
  opacity: 0.72;
}

.mode-3d-btn.is-active {
  color: #ffffff;
  transform: translateY(1px);
}

.mode-3d-btn.mode-swap.is-active {
  background: linear-gradient(180deg, #2580ff 0%, #0d6efd 100%);
  border-color: #0a58ca;
  box-shadow: 0 2px 0 #084298, inset 0 1px 0 rgba(255, 255, 255, 0.3);
}

.mode-3d-btn.mode-refill.is-active {
  background: linear-gradient(180deg, #17c3e6 0%, #0891b2 100%);
  border-color: #0e7490;
  box-shadow: 0 2px 0 #155e75, inset 0 1px 0 rgba(255, 255, 255, 0.3);
}

.mode-3d-btn.mode-newset.is-active {
  background: linear-gradient(180deg, #22c55e 0%, #15803d 100%);
  border-color: #166534;
  box-shadow: 0 2px 0 #14532d, inset 0 1px 0 rgba(255, 255, 255, 0.3);
}

.mode-3d-btn.mode-borrow.is-active {
  background: linear-gradient(180deg, #f59e0b 0%, #d97706 100%);
  border-color: #b45309;
  box-shadow: 0 2px 0 #92400e, inset 0 1px 0 rgba(255, 255, 255, 0.35);
}

.mode-3d-btn.mode-return.is-active {
  background: linear-gradient(180deg, #6366f1 0%, #4338ca 100%);
  border-color: #3730a3;
  box-shadow: 0 2px 0 #312e81, inset 0 1px 0 rgba(255, 255, 255, 0.3);
}

.mode-3d-btn.mode-installment.is-active {
  background: linear-gradient(180deg, #a855f7 0%, #7e22ce 100%);
  border-color: #6b21a8;
  box-shadow: 0 2px 0 #581c87, inset 0 1px 0 rgba(255, 255, 255, 0.3);
}

/* ===== 3D Product Tiles Grid ===== */
.product-3d-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(122px, 1fr));
  gap: 10px;
}

.product-3d-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: space-between;
  text-align: left;
  padding: 9px 11px;
  border-radius: 11px;
  border: 1px solid #cfd8e3;
  background: linear-gradient(180deg, #ffffff 0%, #f3f6fa 100%);
  box-shadow:
    0 4px 0 #c5d0de,
    0 6px 12px rgba(15, 23, 42, 0.08),
    inset 0 1px 0 rgba(255, 255, 255, 0.95);
  color: #1e293b;
  cursor: pointer;
  transition: transform 0.08s ease, box-shadow 0.08s ease, border-color 0.12s ease, background 0.12s ease;
  user-select: none;
}

.product-3d-btn:hover {
  transform: translateY(-1px);
  border-color: #86b7fe;
  box-shadow:
    0 5px 0 #b3c4d9,
    0 8px 14px rgba(13, 110, 253, 0.12),
    inset 0 1px 0 #ffffff;
}

.product-3d-btn:active {
  transform: translateY(3px);
  box-shadow:
    0 1px 0 #c5d0de,
    0 2px 4px rgba(15, 23, 42, 0.08),
    inset 0 2px 4px rgba(15, 23, 42, 0.08);
}

.product-3d-btn.is-selected {
  background: linear-gradient(180deg, #2580ff 0%, #0d6efd 100%);
  border-color: #0a58ca;
  color: #ffffff;
  box-shadow:
    0 4px 0 #084298,
    0 8px 16px rgba(13, 110, 253, 0.28),
    inset 0 1px 0 rgba(255, 255, 255, 0.35);
}

.product-3d-btn.is-selected:active {
  transform: translateY(3px);
  box-shadow:
    0 1px 0 #084298,
    0 2px 6px rgba(13, 110, 253, 0.2),
    inset 0 2px 4px rgba(0, 0, 0, 0.18);
}

.product-3d-brand {
  font-size: 0.78rem;
  font-weight: 700;
  line-height: 1.15;
  letter-spacing: 0.01em;
}

.product-3d-size {
  font-size: 0.72rem;
  opacity: 0.75;
  margin-top: 2px;
}

.product-3d-price {
  margin-top: 6px;
  padding-top: 4px;
  width: 100%;
  border-top: 1px dashed rgba(100, 116, 139, 0.3);
  font-size: 0.82rem;
  font-weight: 800;
  color: #0d6efd;
}

.product-3d-btn.is-selected .product-3d-price {
  color: #ffffff;
  border-top-color: rgba(255, 255, 255, 0.3);
}

.product-3d-btn.is-accessory:not(.is-selected) .product-3d-price {
  color: #495057;
}

/* ===== General 3D Action Buttons ===== */
.btn-3d {
  border-radius: 10px;
  border: 1px solid transparent;
  transition: transform 0.08s ease, box-shadow 0.08s ease;
  user-select: none;
  cursor: pointer;
}

.btn-3d:active:not(:disabled) {
  transform: translateY(3px);
}

.btn-3d:disabled {
  opacity: 0.55;
  cursor: not-allowed;
  box-shadow: none !important;
}

.btn-3d-primary {
  background: linear-gradient(180deg, #2580ff 0%, #0d6efd 100%);
  border-color: #0a58ca;
  color: #fff;
  box-shadow: 0 4px 0 #084298, 0 6px 14px rgba(13, 110, 253, 0.25);
}

.btn-3d-primary:active:not(:disabled) {
  box-shadow: 0 1px 0 #084298;
}

.btn-3d-light {
  background: linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%);
  border-color: #cbd5e1;
  color: #334155;
  box-shadow: 0 3px 0 #cbd5e1;
}

.btn-3d-light:active:not(:disabled) {
  box-shadow: 0 1px 0 #cbd5e1;
}

.btn-3d-outline {
  background: #ffffff;
  border: 2px dashed #86b7fe;
  color: #0d6efd;
  box-shadow: 0 3px 0 #cfe2ff;
}

.btn-3d-outline:active:not(:disabled) {
  box-shadow: 0 1px 0 #cfe2ff;
}

/* ===== Accessories (search + compact rows) ===== */
.acc-line {
  padding: 0.5rem 0;
  border-top: 1px solid var(--bs-border-color-translucent);
}
.acc-line:nth-child(even) { background: rgba(var(--bs-primary-rgb), 0.05); margin: 0 -0.5rem; padding-left: 0.5rem; padding-right: 0.5rem; }
.acc-name { min-width: 0; flex-basis: 140px; }
.acc-qty { width: 110px; flex: 0 0 auto; }
.acc-price { width: 120px; flex: 0 0 auto; }
@media (max-width: 400px) {
  .acc-name { flex-basis: 100%; }
}
</style>