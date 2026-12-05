<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import CustomerPicker from "../../components/CustomerPicker.vue";
import ReceiptModal from "../../components/ReceiptModal.vue";
import AppModal from "../../components/AppModal.vue";
import { formatPeso } from "../../composables/useMoney.js";
import { LINE_LABEL } from "../../utils/receipt.js";

// ============================================================================
// POS — Daily Sales (Bagong Benta). Ang LAHAT ng halaga ay galing sa backend (/sales/quote
// para sa preview, /sales para sa pag-save). Walang money math dito maliban sa
// sukli/utang display na galing sa amountDue ng backend.
// ============================================================================

const auth = useAuthStore();
const settings = computed(() => auth.settings || {});
const products = ref([]);
const loadErr = ref("");

const newClientId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
let uid = 0;
const blankLine = () => ({ uid: ++uid, lineType: "SWAP", productId: "", qty: 1, unitPrice: "", emptyProductId: "", swapFee: "", returnCondition: "EMPTY", depositAmount: "", inst: { totalPrice: "", downpayment: "", months: "" }, prefilled: false });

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
  amountPaid: "",
  cashTendered: "",
  notes: "",
  // Delivery (✅ Phase 5)
  delivery: { enabled: false, address: "", contact: "", notes: "", riderId: "", scheduledAt: "" },
});
const riders = ref([]);
function toggleDelivery() {
  const d = form.delivery;
  d.enabled = !d.enabled;
  if (d.enabled) {
    if (!d.address) d.address = form.customer?.address || "";
    if (!d.contact) d.contact = form.customer?.contactNumber || "";
    // Fee: ang sa huling delivery ng customer (kung meron), kung wala ay ang default
    const fee = prefillInfo.value?.deliveryFee || settings.value.defaultDeliveryFee;
    if (form.deliveryFee === "" && fee) { form.deliveryFee = fee; autoFee = fee; }
    form.paymentMode = "COD";
    if (!riders.value.length) api.get("/deliveries/riders").then((r) => { riders.value = r.data; pickPendingRider(); }).catch(() => {});
  } else {
    if (form.paymentMode === "COD") form.paymentMode = "PAID";
    // In-off ang delivery: alisin ang fee na awtomatikong nilagay (hindi ang manu-manong tinype)
    if (autoFee !== null && Number(form.deliveryFee) === Number(autoFee)) form.deliveryFee = "";
    autoFee = null;
  }
}
let autoFee = null;
// Rider ng huling delivery (auto-fill): ilalagay lang kapag active pa siyang rider (nasa listahan)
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
// Hulugan: cash na presyo ng tangke = New Set − Refill (default; pwedeng taasan)
const tankCashPrice = (p) => (p ? Math.max(0, Math.round((p.newSetPrice - p.refillPrice) * 100)) / 100 : 0);
const instMonths = (l) => Number(l.inst.months || settings.value.installmentMonths || 6);
const instTotal = (l) => (l.inst.totalPrice === "" ? tankCashPrice(productById(l.productId)) : Number(l.inst.totalPrice));
// Preview lang (ang backend ang may huling compute ng schedule)
const instMonthly = (l) => {
  const rest = Math.round(instTotal(l) * 100) - Math.round(Number(l.inst.downpayment || 0) * 100);
  return rest > 0 ? Math.floor(rest / instMonths(l)) / 100 : 0;
};
const hasInstallment = computed(() => form.lines.some((l) => l.lineType === "INSTALLMENT"));
const heldOf = (productId) => (form.customer?.cylindersHeld || []).find((h) => String(h.product) === String(productId))?.qty || 0;
const listPriceOf = (l) => {
  const p = productById(l.productId);
  if (!p) return 0;
  return l.lineType === "NEW_SET" ? p.newSetPrice : l.lineType === "RETURN" ? 0 : p.refillPrice; // ACCESSORY = refillPrice
};

// Mga uri na pwede sa product + customer na ito
function typesFor(l) {
  const p = productById(l.productId);
  if (isAcc(p)) return ["ACCESSORY"];
  const t = ["REFILL", "SWAP"];
  if (!p || p.newSetPrice > 0) t.push("NEW_SET");
  // Pahiram: kahit ₱0 ang deposit (pahiram na walang deposit)
  if (form.customer) t.push("BORROW");
  if (settings.value.enableInstallment && form.customer && (!p || p.newSetPrice > 0)) t.push("INSTALLMENT");
  if (form.customer && (!p || heldOf(p._id) > 0)) t.push("RETURN");
  return t;
}
// Para sa SWAP: ang mga pwedeng empty (parehong product, o ibang brand na parehong size kung naka-on)
function emptyOptions(l) {
  const p = productById(l.productId);
  if (!p || !settings.value.allowCrossBrandSwap) return [];
  return tanks.value.filter((x) => x._id !== p._id && x.size.toLowerCase() === p.size.toLowerCase());
}
const isCross = (l) => l.lineType === "SWAP" && l.emptyProductId && l.emptyProductId !== l.productId;

function onProductOrType(l) {
  l.unitPrice = "";
  l.prefilled = false;
  const ts = typesFor(l);
  if (!ts.includes(l.lineType)) l.lineType = ts.includes("SWAP") ? "SWAP" : ts[0];
  if (l.lineType !== "BORROW") l.depositAmount = "";
  if (l.lineType === "INSTALLMENT") l.qty = 1;
  if (l.lineType !== "SWAP") { l.emptyProductId = ""; l.swapFee = ""; }
  // Kapag napalitan ang product (hal. galing sa auto-fill), huwag iwan ang empty na hindi na pwede —
  // nakatago na ang select nito kaya hindi na maitatama ng cashier
  else if (l.emptyProductId && !emptyOptions(l).some((p) => String(p._id) === String(l.emptyProductId))) {
    l.emptyProductId = ""; l.swapFee = "";
  }
}
const addLine = () => form.lines.push(blankLine());
const removeLine = (i) => { form.lines.splice(i, 1); if (!form.lines.length) addLine(); };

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
      .map((l) => ({
        ...blankLine(),
        lineType: l.lineType, productId: String(l.productId), qty: l.qty,
        // Parehong product ang empty = hindi cross-brand → "" ("Parehong brand" sa select)
        unitPrice: l.unitPrice,
        emptyProductId: l.emptyProductId && String(l.emptyProductId) !== String(l.productId) ? String(l.emptyProductId) : "",
        swapFee: l.swapFee || "", prefilled: true,
      }));
    if (!lines.length) return;
    form.lines = lines;
    prefillInfo.value = { saleNo: data.saleNo, saleDate: data.saleDate, deliveryFee: data.deliveryFee || 0 };

    // Ang iba pang field ng huling benta — ie-edit na lang ng cashier kung may pagbabago.
    // Hindi kinokopya: halagang inabot, ref no., at schedule (iba-iba kada transaksyon).
    if (Number(data.discount) > 0) { form.discount = data.discount; form.discountReason = data.discountReason || ""; }
    if (data.notes) form.notes = data.notes;
    if (["CASH", "GCASH", "BANK"].includes(data.paymentMethod)) form.paymentMethod = data.paymentMethod;
    // Delivery: kapag delivery ang huling order (at naka-on pa ang Delivery sa Settings).
    // Ang delivery fee ay kasama LANG kapag delivery — hindi naisisingil sa benta sa counter.
    if (data.delivery && settings.value.enableDelivery && !form.delivery.enabled) {
      toggleDelivery(); // address/contact ng customer + fee ng huling delivery + COD
      Object.assign(form.delivery, {
        address: data.delivery.address || form.delivery.address,
        contact: data.delivery.contact || form.delivery.contact,
        notes: data.delivery.notes || "",
      });
      if (data.delivery.riderId) pendingRiderId = String(data.delivery.riderId);
      pickPendingRider();
    }
    // Mode ng bayad: COD lang kapag delivery; Utang/Partial lang kapag naka-on ang utang
    const mode = data.paymentMode;
    if (mode === "COD") form.paymentMode = form.delivery.enabled ? "COD" : "PAID";
    else if (["CREDIT", "PARTIAL"].includes(mode)) form.paymentMode = settings.value.enableCredit ? mode : "PAID";
    else if (mode === "PAID") form.paymentMode = "PAID";
  } catch { /* hayaan — manual na lang */ }
});
// Babala: mas mababa ang presyo ng huling order kaysa sa kasalukuyang list price
const belowList = (l) => l.unitPrice !== "" && l.lineType !== "RETURN" && Number(l.unitPrice) < listPriceOf(l);
const useListPrice = (l) => { l.unitPrice = ""; };

// ===== Quote (backend preview) =====
const quote = ref(null);
const quoteErr = ref("");
const quoting = ref(false);
let qTimer = null;
let qSeq = 0;

const payloadLines = () =>
  form.lines.map((l) => ({
    lineType: l.lineType,
    productId: l.productId,
    qty: Number(l.qty),
    ...(l.lineType !== "RETURN" && l.unitPrice !== "" ? { unitPrice: Number(l.unitPrice) } : {}),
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
});
const ready = computed(() => form.lines.length && form.lines.every((l) => l.productId && Number(l.qty) >= 1));

watch(
  () => [form.lines, form.customer?._id, form.discount, form.discountReason, form.deliveryFee, form.delivery.enabled],
  () => {
    clearTimeout(qTimer);
    if (!ready.value) { quote.value = null; quoteErr.value = ""; return; }
    qTimer = setTimeout(async () => {
      const my = ++qSeq;
      quoting.value = true;
      try {
        const { data } = await api.post("/sales/quote", { ...baseBody(), paymentMode: "PAID" });
        if (my === qSeq) { quote.value = data; quoteErr.value = ""; }
      } catch (e) {
        if (my === qSeq) { quote.value = null; quoteErr.value = errMsg(e); }
      } finally {
        if (my === qSeq) quoting.value = false;
      }
    }, 350);
  },
  { deep: true }
);

// Display lang: utang at sukli mula sa amountDue ng backend (centavos)
const cents = (v) => Math.round(Number(v || 0) * 100);
const paidNow = computed(() => {
  if (!quote.value) return 0;
  const due = cents(quote.value.amountDue);
  if (form.paymentMode === "CREDIT" || form.paymentMode === "COD") return 0;
  if (form.paymentMode === "PARTIAL") return Math.min(cents(form.amountPaid), due);
  return due;
});
const utangNow = computed(() => (quote.value && form.paymentMode !== "COD" ? (cents(quote.value.amountDue) - paidNow.value) / 100 : 0));
const sukli = computed(() => (form.cashTendered === "" || form.paymentMethod !== "CASH" || ["CREDIT", "COD"].includes(form.paymentMode) ? null : (cents(form.cashTendered) - paidNow.value) / 100));
// Hulugan: ang gas at downpayment ay bayad nang buo ngayon (walang utang/COD)
const canCredit = computed(() => settings.value.enableCredit && !!form.customer && !hasInstallment.value);
watch(hasInstallment, (on) => { if (on) form.paymentMode = "PAID"; });
watch(canCredit, (ok) => { if (!ok && form.paymentMode !== "COD") form.paymentMode = "PAID"; });

// ===== Save =====
const saving = ref(false);
const saveErr = ref("");
const shortage = ref(null);
const receipt = ref(null);

async function save(confirmStockCorrection = false) {
  saveErr.value = "";
  saving.value = true;
  try {
    const body = {
      ...baseBody(),
      clientId: form.clientId,
      paymentMode: quote.value && quote.value.amountDue === 0 ? "PAID" : form.paymentMode,
      ...(form.paymentMode === "PARTIAL" ? { amountPaid: Number(form.amountPaid) } : {}),
      paymentMethod: form.paymentMethod,
      paymentRefNo: form.paymentMethod === "CASH" ? "" : form.paymentRefNo,
      ...(form.cashTendered !== "" && !["CREDIT", "COD"].includes(form.paymentMode) && form.paymentMethod === "CASH" ? { cashTendered: Number(form.cashTendered) } : {}),
      notes: form.notes,
      ...(form.delivery.enabled ? { delivery: {
        enabled: true, address: form.delivery.address, contact: form.delivery.contact, notes: form.delivery.notes,
        riderId: form.delivery.riderId || undefined,
        scheduledAt: form.delivery.scheduledAt ? new Date(form.delivery.scheduledAt).toISOString() : undefined,
      } } : {}),
      confirmStockCorrection,
    };
    const { data } = await api.post("/sales", body);
    shortage.value = null;
    receipt.value = data;
  } catch (e) {
    if (e.response?.data?.code === "STOCK_SHORT") shortage.value = e.response.data;
    else saveErr.value = errMsg(e, "Hindi ma-save ang benta.");
  } finally {
    saving.value = false;
  }
}

function reset() {
  receipt.value = null;
  Object.assign(form, {
    clientId: newClientId(), customer: null, lines: [blankLine()], discount: "", discountReason: "",
    deliveryFee: "", paymentMode: "PAID", paymentMethod: "CASH", paymentRefNo: "", amountPaid: "", cashTendered: "", notes: "",
    delivery: { enabled: false, address: "", contact: "", notes: "", riderId: "", scheduledAt: "" },
  });
  prefillInfo.value = null;
  autoFee = null;
  pendingRiderId = null;
  quote.value = null;
  saveErr.value = "";
  loadProducts();
}

async function loadProducts() {
  try {
    products.value = (await api.get("/products")).data;
  } catch (e) {
    loadErr.value = errMsg(e);
  }
}
onMounted(() => { loadProducts(); auth.refreshMe().catch(() => {}); });
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-cart-check me-2 text-primary"></i>Daily Sales</h5>
        <small class="text-muted">Refill · Swap · New Set · Borrow · Return · Accessories<template v-if="settings.enableInstallment"> · Hulugan</template></small>
      </div>
      <router-link to="/sales" class="btn btn-outline-secondary btn-sm"><i class="bi bi-list-ul me-1"></i>Sales Record</router-link>
    </div>

    <div v-if="loadErr" class="alert alert-danger py-2 small">{{ loadErr }}</div>
    <div v-else-if="!products.length" class="alert alert-info py-2 small">Wala pang active na product. Kailangan munang mag-setup ang admin sa Products &amp; Pricing.</div>

    <div class="row g-3">
      <!-- ================= Kaliwa: customer + lines ================= -->
      <div class="col-12 col-lg-7">
        <div class="card border-0 shadow-sm mb-3">
          <div class="card-body">
            <label class="form-label small fw-semibold mb-1">Customer</label>
            <CustomerPicker v-model="form.customer" />
            <div v-if="prefillInfo" class="small text-primary mt-2">
              <i class="bi bi-arrow-repeat me-1"></i>Na-auto-fill mula sa huling order #{{ prefillInfo.saleNo }}
              ({{ new Date(prefillInfo.saleDate).toLocaleDateString("en-PH", { timeZone: "Asia/Manila" }) }}): items, bayad, discount, note at delivery. I-edit kung may pagbabago.
            </div>
          </div>
        </div>

        <!-- Delivery (✅ Phase 5) -->
        <div v-if="settings.enableDelivery" class="card border-0 shadow-sm mb-3">
          <div class="card-body py-2">
            <div class="form-check form-switch mb-0">
              <input id="posDelivery" class="form-check-input" type="checkbox" :checked="form.delivery.enabled" @change="toggleDelivery" />
              <label class="form-check-label fw-semibold small" for="posDelivery"><i class="bi bi-truck me-1"></i>Delivery</label>
            </div>
            <div v-if="form.delivery.enabled" class="row g-2 mt-1">
              <div v-if="!form.customer" class="col-12"><div class="alert alert-warning py-1 px-2 small mb-0">Pumili ng customer para sa delivery.</div></div>
              <div class="col-12 col-sm-8">
                <label class="form-label small mb-0 text-muted">Address *</label>
                <input v-model="form.delivery.address" type="text" maxlength="200" class="form-control form-control-sm" />
              </div>
              <div class="col-12 col-sm-4">
                <label class="form-label small mb-0 text-muted">Contact</label>
                <input v-model="form.delivery.contact" type="tel" maxlength="30" class="form-control form-control-sm" />
              </div>
              <div class="col-6 col-sm-4">
                <label class="form-label small mb-0 text-muted">Rider</label>
                <select v-model="form.delivery.riderId" class="form-select form-select-sm">
                  <option value="">— Mamaya na —</option>
                  <option v-for="r in riders" :key="r._id" :value="r._id">{{ r.fullName || r.username }} ({{ r.open }})</option>
                </select>
              </div>
              <div v-if="settings.enableScheduledDelivery" class="col-6 col-sm-4">
                <label class="form-label small mb-0 text-muted">Para kailan</label>
                <input v-model="form.delivery.scheduledAt" type="datetime-local" class="form-control form-control-sm" />
              </div>
              <div class="col-12 col-sm">
                <label class="form-label small mb-0 text-muted">Note sa rider</label>
                <input v-model="form.delivery.notes" type="text" maxlength="200" class="form-control form-control-sm" placeholder="hal. sa tabi ng sari-sari store" />
              </div>
            </div>
          </div>
        </div>

        <div v-for="(l, i) in form.lines" :key="l.uid" class="card border-0 shadow-sm mb-2">
          <div class="card-body py-2">
            <div class="d-flex align-items-center justify-content-between mb-2">
              <span v-if="isAcc(productById(l.productId))" class="badge text-bg-secondary"><i class="bi bi-tools me-1"></i>Accessory</span>
              <div v-else class="btn-group btn-group-sm flex-wrap" role="group" :aria-label="`Uri ng line ${i + 1}`">
                <template v-for="t in TANK_TYPES" :key="t">
                  <button type="button" class="btn" :disabled="!typesFor(l).includes(t)"
                    :class="l.lineType === t ? 'btn-primary' : 'btn-outline-primary'"
                    @click="l.lineType = t; onProductOrType(l)">{{ LINE_LABEL[t] }}</button>
                </template>
              </div>
              <button class="btn btn-sm btn-link text-danger" :aria-label="`Tanggalin ang line ${i + 1}`" @click="removeLine(i)">
                <i class="bi bi-trash"></i>
              </button>
            </div>

            <div class="row g-2 align-items-end">
              <div class="col-12 col-sm-6">
                <label class="form-label small mb-0 text-muted">Product</label>
                <select v-model="l.productId" class="form-select form-select-sm" @change="onProductOrType(l)">
                  <option value="" disabled>Piliin…</option>
                  <optgroup v-if="tanks.length" label="LPG">
                    <option v-for="p in tanks" :key="p._id" :value="p._id">{{ p.brand }} {{ p.size }}</option>
                  </optgroup>
                  <optgroup v-if="accessories.length" label="Accessories">
                    <option v-for="p in accessories" :key="p._id" :value="p._id">{{ p.brand }} {{ p.size }}</option>
                  </optgroup>
                </select>
              </div>
              <div class="col-4 col-sm-2">
                <label class="form-label small mb-0 text-muted">Dami</label>
                <input v-model.number="l.qty" type="number" min="1" step="1" class="form-control form-control-sm" :disabled="l.lineType === 'INSTALLMENT'" />
              </div>
              <div v-if="l.lineType !== 'RETURN'" class="col-8 col-sm-4">
                <label class="form-label small mb-0 text-muted">
                  Presyo <span v-if="l.productId">(list {{ formatPeso(listPriceOf(l)) }})</span>
                </label>
                <div class="input-group input-group-sm">
                  <span class="input-group-text">₱</span>
                  <input v-model="l.unitPrice" type="number" min="0" step="0.01" class="form-control"
                    :class="{ 'bg-warning-subtle': belowList(l) }" :placeholder="l.productId ? String(listPriceOf(l)) : ''" />
                </div>
              </div>
              <div v-else class="col-8 col-sm-4">
                <label class="form-label small mb-0 text-muted">Kondisyon</label>
                <select v-model="l.returnCondition" class="form-select form-select-sm">
                  <option value="EMPTY">Empty</option>
                  <option value="FULL">Full (may laman)</option>
                </select>
              </div>
            </div>

            <div v-if="belowList(l)" class="small text-warning-emphasis mt-1">
              <i class="bi bi-exclamation-triangle me-1"></i>Mas mababa sa kasalukuyang presyo ({{ formatPeso(listPriceOf(l)) }}).
              <button class="btn btn-link btn-sm p-0 align-baseline" @click="useListPrice(l)">Gamitin ang bagong presyo</button>
            </div>

            <!-- SWAP: empty na dala -->
            <div v-if="l.lineType === 'SWAP' && emptyOptions(l).length" class="row g-2 mt-1">
              <div class="col-12 col-sm-6">
                <label class="form-label small mb-0 text-muted">Empty na dala ng customer</label>
                <select v-model="l.emptyProductId" class="form-select form-select-sm">
                  <option value="">Parehong brand</option>
                  <option v-for="p in emptyOptions(l)" :key="p._id" :value="p._id">{{ p.brand }} {{ p.size }} (cross-brand)</option>
                </select>
              </div>
              <div v-if="isCross(l)" class="col-6 col-sm-3">
                <label class="form-label small mb-0 text-muted">Swap fee / pc</label>
                <input v-model="l.swapFee" type="number" min="0" step="0.01" class="form-control form-control-sm"
                  :placeholder="String(settings.crossBrandSwapFee || 0)" />
              </div>
            </div>
            <div v-if="l.lineType === 'BORROW' && productById(l.productId)" class="row g-2 mt-1 align-items-end">
              <div class="col-6 col-sm-4">
                <label class="form-label small mb-0 text-muted" :for="`dep${l.uid}`">Deposit / pc (refundable)</label>
                <div class="input-group input-group-sm">
                  <span class="input-group-text">₱</span>
                  <input :id="`dep${l.uid}`" v-model="l.depositAmount" type="number" min="0" step="0.01" class="form-control"
                    :placeholder="String(productById(l.productId).depositAmount || 0)" />
                </div>
              </div>
              <div class="col small text-info-emphasis">
                <i class="bi bi-safe me-1"></i>
                <template v-if="Number(l.depositAmount === '' ? productById(l.productId).depositAmount : l.depositAmount) > 0">Ibabalik ang deposit kapag isinauli ang tangke.</template>
                <template v-else>Pahiram na <strong>walang deposit</strong> — nakatala pa rin na hawak ng customer.</template>
              </div>
            </div>
            <!-- Hulugan: tangke lang ang hinuhulugan; ang gas ay bayad ngayon -->
            <div v-if="l.lineType === 'INSTALLMENT' && productById(l.productId)" class="border rounded-3 p-2 mt-2 bg-light">
              <div class="small fw-semibold mb-1"><i class="bi bi-calendar2-check me-1 text-primary"></i>Hulugang tangke</div>
              <div class="row g-2">
                <div class="col-12 col-sm-4">
                  <label class="form-label small mb-0 text-muted" :for="`ip${l.uid}`">Presyo ng tangke</label>
                  <div class="input-group input-group-sm"><span class="input-group-text">₱</span>
                    <input :id="`ip${l.uid}`" v-model="l.inst.totalPrice" type="number" min="0" step="0.01" class="form-control" :placeholder="String(tankCashPrice(productById(l.productId)))" /></div>
                  <div class="form-text mt-0">Cash: {{ formatPeso(tankCashPrice(productById(l.productId))) }}<span v-if="instTotal(l) > tankCashPrice(productById(l.productId))"> · patong {{ formatPeso(instTotal(l) - tankCashPrice(productById(l.productId))) }}</span></div>
                </div>
                <div class="col-6 col-sm-4">
                  <label class="form-label small mb-0 text-muted" :for="`id${l.uid}`">Downpayment (ngayon)</label>
                  <div class="input-group input-group-sm"><span class="input-group-text">₱</span>
                    <input :id="`id${l.uid}`" v-model="l.inst.downpayment" type="number" min="0" step="0.01" class="form-control" placeholder="0" /></div>
                </div>
                <div class="col-6 col-sm-4">
                  <label class="form-label small mb-0 text-muted" :for="`im${l.uid}`">Ilang buwan</label>
                  <input :id="`im${l.uid}`" v-model="l.inst.months" type="number" min="1" max="24" step="1" class="form-control form-control-sm" :placeholder="String(settings.installmentMonths || 6)" />
                </div>
              </div>
              <div class="small mt-1">
                Hulog: <strong>≈ {{ formatPeso(instMonthly(l)) }}</strong> × {{ instMonths(l) }} buwan.
                <span class="text-muted">Ang gas ({{ formatPeso(listPriceOf(l)) }}) at downpayment ay babayaran ngayon. Sa dealer pa ang tangke hangga't hindi bayad nang buo.</span>
              </div>
            </div>
            <div v-if="l.lineType === 'RETURN' && l.productId" class="small text-muted mt-1">
              Hawak ng customer: {{ heldOf(l.productId) }} — ire-refund ang aktwal na deposit na ibinayad nila.
            </div>
          </div>
        </div>
        <button class="btn btn-outline-primary btn-sm" @click="addLine"><i class="bi bi-plus-lg me-1"></i>Isa pang item</button>
      </div>

      <!-- ================= Kanan: totals + bayad ================= -->
      <div class="col-12 col-lg-5">
        <div class="card border-0 shadow-sm sticky-lg-top" style="top: 1rem;">
          <div class="card-body">
            <h6 class="fw-bold mb-2">Buod <span v-if="quoting" class="spinner-border spinner-border-sm text-secondary ms-1"></span></h6>
            <div v-if="quoteErr" class="alert alert-warning py-1 px-2 small">{{ quoteErr }}</div>

            <div class="row g-2 mb-2">
              <div class="col-5">
                <label class="form-label small mb-0 text-muted">Discount</label>
                <input v-model="form.discount" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="0" />
              </div>
              <div class="col-7">
                <label class="form-label small mb-0 text-muted">Dahilan ng discount</label>
                <input v-model="form.discountReason" type="text" maxlength="120" class="form-control form-control-sm" :disabled="!Number(form.discount)" />
              </div>
              <div v-if="settings.enableDelivery" class="col-5">
                <label class="form-label small mb-0 text-muted">Delivery fee</label>
                <input v-model="form.deliveryFee" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="0" />
              </div>
            </div>

            <template v-if="quote">
              <div v-if="quote.shortages.length" class="alert alert-warning py-1 px-2 small">
                <i class="bi bi-exclamation-triangle me-1"></i>Kulang ang FULL sa system:
                <span v-for="s in quote.shortages" :key="s.product" class="d-block">{{ s.label }}: {{ s.available }} lang, {{ s.needed }} ang kailangan</span>
              </div>
              <div class="small">
                <div v-if="quote.gasTotal || !quote.accessoryTotal" class="d-flex justify-content-between"><span>Gas / set</span><span>{{ formatPeso(quote.gasTotal) }}</span></div>
                <div v-if="quote.accessoryTotal" class="d-flex justify-content-between"><span>Accessories</span><span>{{ formatPeso(quote.accessoryTotal) }}</span></div>
                <div v-if="quote.installmentDownTotal" class="d-flex justify-content-between"><span>Downpayment ng tangke</span><span>{{ formatPeso(quote.installmentDownTotal) }}</span></div>
                <div v-if="quote.swapFeeTotal" class="d-flex justify-content-between"><span>Swap fee</span><span>{{ formatPeso(quote.swapFeeTotal) }}</span></div>
                <div v-if="quote.depositTotal" class="d-flex justify-content-between"><span>Deposit</span><span>{{ formatPeso(quote.depositTotal) }}</span></div>
                <div v-if="quote.deliveryFee" class="d-flex justify-content-between"><span>Delivery fee</span><span>{{ formatPeso(quote.deliveryFee) }}</span></div>
                <div v-if="quote.discount" class="d-flex justify-content-between text-success"><span>Discount</span><span>−{{ formatPeso(quote.discount) }}</span></div>
                <div class="d-flex justify-content-between fw-semibold border-top pt-1 mt-1"><span>Kabuuan</span><span>{{ formatPeso(quote.chargesTotal) }}</span></div>
                <template v-if="quote.refundTotal">
                  <div class="d-flex justify-content-between text-info-emphasis"><span>Deposit refund</span><span>{{ formatPeso(quote.refundTotal) }}</span></div>
                  <div v-if="quote.refundToDebt" class="d-flex justify-content-between text-muted ps-2"><span>→ ibinawas sa utang</span><span>{{ formatPeso(quote.refundToDebt) }}</span></div>
                  <div v-if="quote.refundToCharges" class="d-flex justify-content-between text-muted ps-2"><span>→ pambayad sa benta</span><span>{{ formatPeso(quote.refundToCharges) }}</span></div>
                  <div v-if="quote.cashRefund" class="d-flex justify-content-between fw-semibold text-danger ps-2"><span>→ IBALIK NA CASH</span><span>{{ formatPeso(quote.cashRefund) }}</span></div>
                </template>
              </div>
              <div class="d-flex justify-content-between align-items-center bg-primary-subtle rounded-3 px-3 py-2 my-2">
                <span class="fw-bold">Babayaran</span><span class="fs-4 fw-bold text-primary">{{ formatPeso(quote.amountDue) }}</span>
              </div>

              <template v-if="quote.amountDue > 0">
                <div class="btn-group btn-group-sm w-100 mb-2">
                  <button v-if="form.delivery.enabled && !hasInstallment" class="btn" :class="form.paymentMode === 'COD' ? 'btn-primary' : 'btn-outline-primary'" @click="form.paymentMode = 'COD'">COD</button>
                  <button class="btn" :class="form.paymentMode === 'PAID' ? 'btn-success' : 'btn-outline-success'" @click="form.paymentMode = 'PAID'">Bayad</button>
                  <button class="btn" :disabled="!canCredit" :class="form.paymentMode === 'CREDIT' ? 'btn-danger' : 'btn-outline-danger'" @click="form.paymentMode = 'CREDIT'">Utang</button>
                  <button class="btn" :disabled="!canCredit" :class="form.paymentMode === 'PARTIAL' ? 'btn-warning' : 'btn-outline-warning'" @click="form.paymentMode = 'PARTIAL'">Partial</button>
                </div>
                <div v-if="hasInstallment" class="form-text mt-0 mb-2">Sa hulugan, bayad nang buo ngayon ang gas at downpayment.</div>
                <div v-else-if="!canCredit && settings.enableCredit" class="form-text mt-0 mb-2">Pumili ng customer para sa utang/partial.</div>
                <div v-if="form.paymentMode === 'COD'" class="small text-primary mb-2"><i class="bi bi-truck me-1"></i>Kokolektahin ng rider pag-deliver: <strong>{{ formatPeso(quote.amountDue) }}</strong></div>
                <div v-if="!['CREDIT', 'COD'].includes(form.paymentMode)" class="d-flex gap-2 align-items-center mb-2">
                  <div class="btn-group btn-group-sm" role="group" aria-label="Paraan ng bayad">
                    <button v-for="m in [['CASH', 'Cash'], ['GCASH', 'GCash'], ['BANK', 'Bank']]" :key="m[0]" type="button" class="btn"
                      :class="form.paymentMethod === m[0] ? 'btn-secondary' : 'btn-outline-secondary'" @click="form.paymentMethod = m[0]">{{ m[1] }}</button>
                  </div>
                  <input v-if="form.paymentMethod !== 'CASH'" v-model="form.paymentRefNo" type="text" maxlength="60" class="form-control form-control-sm" placeholder="Ref no." />
                </div>
                <div class="row g-2">
                  <div v-if="form.paymentMode === 'PARTIAL'" class="col-6">
                    <label class="form-label small mb-0 text-muted">Ibinayad</label>
                    <input v-model="form.amountPaid" type="number" min="0" step="0.01" class="form-control form-control-sm" />
                  </div>
                  <div v-if="!['CREDIT', 'COD'].includes(form.paymentMode) && form.paymentMethod === 'CASH'" class="col-6">
                    <label class="form-label small mb-0 text-muted">Cash na inabot</label>
                    <input v-model="form.cashTendered" type="number" min="0" step="0.01" class="form-control form-control-sm" />
                  </div>
                </div>
                <div class="small mt-2">
                  <div v-if="utangNow > 0" class="d-flex justify-content-between text-danger fw-semibold"><span>Magiging utang</span><span>{{ formatPeso(utangNow) }}</span></div>
                  <div v-if="sukli !== null" class="d-flex justify-content-between fw-semibold" :class="sukli < 0 ? 'text-danger' : ''">
                    <span>{{ sukli < 0 ? "Kulang" : "Sukli" }}</span><span>{{ formatPeso(Math.abs(sukli)) }}</span>
                  </div>
                </div>
              </template>
            </template>
            <div v-else-if="!quoteErr" class="text-muted small py-3 text-center">Pumili ng product para makita ang total.</div>

            <input v-model="form.notes" type="text" maxlength="300" class="form-control form-control-sm mt-2" placeholder="Note (optional)" />
            <div v-if="saveErr" class="alert alert-danger py-1 px-2 small mt-2 mb-0">{{ saveErr }}</div>
            <button class="btn btn-primary w-100 fw-bold py-2 mt-2" :disabled="saving || !quote || (sukli !== null && sukli < 0)" @click="save(false)">
              <span v-if="saving" class="spinner-border spinner-border-sm me-1"></span>
              <i v-else class="bi bi-check2-circle me-1"></i>I-save ang Benta
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Kulang na stock: i-verify -->
    <AppModal v-if="shortage" title="I-verify ang Stock" icon="bi-exclamation-triangle" @close="shortage = null">
      <p class="small mb-2">{{ shortage.message }}</p>
      <ul class="small">
        <li v-for="s in shortage.details" :key="s.product">
          <strong>{{ s.label }}</strong>: {{ s.available }} sa system, {{ s.needed }} ang ibebenta (kulang {{ s.shortfall }})
        </li>
      </ul>
      <p class="small text-muted mb-0">
        Kung <strong>may stock pa sa aktwal</strong>, ituloy — itatama ng system ang inventory (+{{ shortage.details.reduce((n, s) => n + s.shortfall, 0) }})
        at makikita ito ng admin sa audit.
      </p>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="shortage = null">Huwag muna</button>
        <button class="btn btn-warning btn-sm fw-semibold" :disabled="saving" @click="save(true)">
          <span v-if="saving" class="spinner-border spinner-border-sm me-1"></span>May stock — ituloy ang benta
        </button>
      </template>
    </AppModal>

    <ReceiptModal v-if="receipt" :sale="receipt" primary-label="Bagong Benta" @primary="reset" @close="reset" />
  </div>
</template>
