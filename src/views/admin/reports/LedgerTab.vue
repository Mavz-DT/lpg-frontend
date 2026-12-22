<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import { useRouter } from "vue-router";
import api, { errMsg } from "../../../services/api.js";
import ReportTable from "./ReportTable.vue";
import { formatPeso } from "../../../composables/useMoney.js";
import { DISCOUNT_SOURCE } from "../../../utils/customerDiscount.js";
import { saleNoLabel } from "../../../utils/receipt.js";
import { today, addDays, flat, dayLabel, weekday } from "./shared.js";

// Mga LPG-only na report: Cash, Utang Aging, Cashiers, Audit (nasa WRS-style na card)
const props = defineProps({ kind: { type: String, required: true } }); // cash | aging | cashiers | exceptions
const router = useRouter();

const monthStart = `${today.slice(0, 7)}-01`;
const prevMonthStart = `${addDays(monthStart, -1).slice(0, 7)}-01`;
const PRESETS = [
  { key: "today", label: "Ngayon", from: today, to: today },
  { key: "month", label: "Ngayong buwan", from: monthStart, to: today },
  { key: "prev", label: "Nakaraang buwan", from: prevMonthStart, to: addDays(monthStart, -1) },
];
// Audit: huling 31 araw lang (retention; kapareho ng API)
const AUDIT_DAYS = 31;
const auditMin = addDays(today, -(AUDIT_DAYS - 1));
const isAudit = computed(() => props.kind === "exceptions");
const AUDIT_PRESETS = [
  { key: "today", label: "Ngayon", from: today, to: today },
  { key: "7", label: "Huling 7 araw", from: addDays(today, -6), to: today },
  { key: "30", label: `Huling ${AUDIT_DAYS} araw`, from: auditMin, to: today },
];
const presets = computed(() => (isAudit.value ? AUDIT_PRESETS : PRESETS));
const range = reactive(props.kind === "exceptions" ? { from: auditMin, to: today } : { from: monthStart, to: today });
const needsRange = computed(() => props.kind !== "aging");
const data = ref(null);
const loading = ref(false);
const error = ref("");

async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = (await api.get(`/reports/${props.kind}`, { params: needsRange.value ? { ...range } : {} })).data;
  } catch (e) {
    error.value = errMsg(e);
    data.value = null;
  } finally {
    loading.value = false;
  }
}
watch(() => [range.from, range.to], load);
onMounted(load);

const FLAG = { VOIDED: "Voided", DISCOUNT: "Discount", PRICE_OVERRIDE: "Binagong presyo", STOCK_CORRECTION: "Kulang ang stock", BACKDATED: "Backdated" };
const detail = (r) => [
  r.status === "VOIDED" ? `Void ni ${r.voidedByName}: ${r.voidReason}` : "",
  r.discount > 0 ? `Discount ${formatPeso(r.discount)} (${r.discountReason})` : "",
  r.backdated && r.encodedAt ? `In-encode noong ${new Date(r.encodedAt).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" })} ni ${r.cashier}` : "",
  ...r.overrides.map((o) => `${o.label} ×${o.qty}: ${formatPeso(o.listPrice)} → ${formatPeso(o.unitPrice)}`),
].filter(Boolean).join(" · ");
// −₱20.00 (kulang) / +₱50.00 (sobra) / ₱0.00; blangko kapag hindi nabilang
const signedPeso = (n) => (n === null || n === undefined ? "" : n === 0 ? formatPeso(0) : `${n < 0 ? "−" : "+"}${formatPeso(Math.abs(n))}`);
const CC_STATUS = { MATCH: "Tugma", SHORT: "Kulang", OVER: "Sobra", NOT_COUNTED: "Hindi nabilang" };
const gb = (o) => (o ? Math.round(((o.GCASH || 0) + (o.BANK || 0)) * 100) / 100 : 0);

const META = {
  cash: {
    title: "Cash kada Araw", icon: "bi-cash-stack",
    columns: [
      { key: "day", label: "Petsa", type: "text", get: (r) => `${dayLabel(r.day)} (${weekday(r.day)})`, nowrap: true },
      { key: "sc", label: "Benta: Cash", type: "money", get: (r) => r.salePaid?.CASH },
      { key: "sg", label: "Benta: GCash/Bank", type: "money", get: (r) => gb(r.salePaid) },
      { key: "pc", label: "Bayad utang: Cash", type: "money", get: (r) => r.payments?.CASH },
      { key: "pg", label: "Bayad utang: GCash/Bank", type: "money", get: (r) => gb(r.payments) },
      { key: "hc", label: "Hulog: Cash", type: "money", get: (r) => r.installmentPaid?.CASH },
      { key: "hn", label: "Hulog: GCash/Bank", type: "money", get: (r) => gb(r.installmentPaid) },
      { key: "remitted", label: "Remit ng rider", type: "money" },
      { key: "cashRefund", label: "Refund (cash)", type: "money" },
      { key: "spc", label: "Supplier (kaha)", type: "money", get: (r) => r.supplierPaid?.CASH },
      { key: "epc", label: "Expenses (kaha)", type: "money", get: (r) => r.expensePaid?.CASH },
      { key: "bpc", label: "Bills (kaha)", type: "money", get: (r) => r.billPaid?.CASH },
      { key: "ppc", label: "Sahod/bale (kaha)", type: "money", get: (r) => r.payrollPaid?.CASH },
      { key: "ownerDraw", label: "Kinuha ng may-ari", type: "money" },
      { key: "ownerDeducted", label: "Bawas (Owner)", type: "money" },
      { key: "cashOnHand", label: "Cash sa kaha", type: "money" },
      { key: "newCredit", label: "Bagong utang", type: "money" },
    ],
    note: "Cash sa kaha = cash na natanggap (benta, bayad, hulog, remit ng rider) − refund − ibinayad mula sa kaha (supplier, expenses, bills, sahod/bale) − kinuha ng may-ari (personal; hindi gastos) − 'Bawas (Owner)' na naka-ON sa Summary Calculations. Hanggang 120 araw kada range.",
  },
  "cash-count": {
    title: "Cash Count (kulang / sobra sa kaha)", icon: "bi-calculator",
    columns: [
      { key: "day", label: "Petsa", type: "text", get: (r) => `${dayLabel(r.day)} (${weekday(r.day)})`, nowrap: true },
      { key: "opening", label: "Panimulang pera", type: "money" },
      { key: "cashIn", label: "+ Cash na pumasok", type: "money" },
      { key: "cashOut", label: "− Cash na lumabas", type: "money" },
      { key: "ownerDraw", label: "Dito: kinuha ng may-ari", type: "money" },
      { key: "expected", label: "= Dapat na laman", type: "money" },
      { key: "counted", label: "Nabilang", type: "money" },
      { key: "diff", label: "Kulang / Sobra", type: "text", get: (r) => signedPeso(r.diff), nowrap: true },
      { key: "status", label: "Resulta", type: "text", get: (r) => CC_STATUS[r.status], nowrap: true },
      { key: "note", label: "Paliwanag", type: "text" },
      { key: "countedByName", label: "Binilang ni", type: "text", get: (r) => r.countedByName + (r.offline ? " (offline)" : ""), nowrap: true },
    ],
    note: "Dapat na laman = panimulang pera + cash na pumasok (benta, bayad sa utang, hulog, remit ng rider) − cash na lumabas (refund, supplier, expenses, bills, sahod/bale mula sa kaha, at kinuha ng may-ari). Ang 'Bawas (Owner)' ay hindi kasama dahil hindi ito galing sa kaha. Negatibo = kulang. Live ang dapat na laman: kasama ang offline na benta o void na dumating pagkatapos ng bilang. Hanggang 120 araw kada range.",
  },
  aging: {
    title: "Utang Aging", icon: "bi-hourglass-split",
    columns: [
      { key: "name", label: "Customer", type: "text", nowrap: true },
      { key: "contactNumber", label: "Contact", type: "text" },
      { key: "balance", label: "Utang", type: "money" },
      { key: "b1", label: "0–30 araw", type: "money", get: (r) => r.buckets?.["0–30"] },
      { key: "b2", label: "31–60", type: "money", get: (r) => r.buckets?.["31–60"] },
      { key: "b3", label: "61–90", type: "money", get: (r) => r.buckets?.["61–90"] },
      { key: "b4", label: "90+", type: "money", get: (r) => r.buckets?.["90+"] },
      { key: "daysOldest", label: "Pinakaluma (araw)", type: "int" },
    ],
    note: "Kasalukuyang utang, hinati ayon sa tagal. Ang bayad ay pambayad sa pinakamatandang utang. I-click ang customer para buksan.",
  },
  cashiers: {
    title: "Benta at Bayad kada Cashier", icon: "bi-person-badge",
    columns: [
      { key: "cashier", label: "Cashier", type: "text", nowrap: true },
      { key: "sales", label: "Benta (#)", type: "int" },
      { key: "voided", label: "Voided", type: "int" },
      { key: "revenue", label: "Benta (₱)", type: "money" },
      { key: "collected", label: "Natanggap sa benta", type: "money" },
      { key: "discounts", label: "Discounts", type: "money" },
      { key: "payments", label: "Bayad (#)", type: "int" },
      { key: "paymentAmount", label: "Bayad (₱)", type: "money" },
    ],
  },
  exceptions: {
    title: "Audit (void, discount, binagong presyo, kulang ang stock, backdated)", icon: "bi-shield-exclamation",
    note: "Huling 31 araw lang ang ipinapakita ng Audit. Ang mas lumang benta ay hindi nabubura: nasa Sales Record, Reports at Customer pa rin.",
    columns: [
      { key: "no", label: "#", type: "text", get: (r) => saleNoLabel(r.saleNo), nowrap: true },
      { key: "date", label: "Kailan", type: "text", get: (r) => new Date(r.saleDate).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }), nowrap: true },
      { key: "customerName", label: "Customer", type: "text" },
      { key: "cashier", label: "Cashier", type: "text" },
      { key: "flags", label: "Uri", type: "text", get: (r) => r.flags.map((f) => FLAG[f]).join(", ") },
      { key: "detail", label: "Detalye", type: "text", get: (r) => detail(r) },
    ],
  },
};
// Audit: pagbabago sa naka-set na discount ng mga customer
const DISC_COLUMNS = [
  { key: "at", label: "Kailan", type: "text", get: (r) => new Date(r.at).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }), nowrap: true },
  { key: "customerName", label: "Customer", type: "text" },
  { key: "label", label: "Tangke", type: "text" },
  { key: "from", label: "Dati", type: "text", get: (r) => (r.from === null ? "Wala pa" : formatPeso(r.from)) },
  { key: "to", label: "Bago", type: "text", get: (r) => formatPeso(r.to) },
  { key: "source", label: "Saan binago", type: "text", get: (r) => `${DISCOUNT_SOURCE[r.source]}${r.saleNo ? ` · Benta ${saleNoLabel(r.saleNo)}` : ""}` },
  { key: "byName", label: "Nino", type: "text" },
];
const DRAW_COLUMNS = [
  { key: "day", label: "Petsa", type: "text", get: (r) => `${dayLabel(r.day)} (${weekday(r.day)})`, nowrap: true },
  { key: "amount", label: "Halaga", type: "money" },
  { key: "note", label: "Para saan", type: "text" },
  { key: "createdByName", label: "Itinala ni", type: "text" },
  { key: "voided", label: "Status", type: "text", get: (r) => (r.voided ? `Void ni ${r.voidedByName}: ${r.voidReason}` : "Kasama") },
];
const meta = computed(() => META[props.kind]);
const rows = computed(() => data.value?.rows || []);
const foot = computed(() => {
  if (!data.value || !rows.value.length) return [];
  if (props.kind === "cash") return [{ label: "TOTAL", values: flat(data.value.total, meta.value.columns) }];
  if (props.kind === "cash-count") return [{ label: "TOTAL", values: { cashIn: data.value.total.cashIn, cashOut: data.value.total.cashOut, ownerDraw: data.value.total.ownerDraw, diff: `${signedPeso(data.value.total.net)} (net)` } }];
  if (props.kind === "aging") return [{ label: "TOTAL", values: flat({ balance: data.value.total, buckets: data.value.totals }, meta.value.columns) }];
  if (props.kind === "cashiers") {
    const s = (k) => Math.round(rows.value.reduce((t, r) => t + (r[k] || 0), 0) * 100) / 100;
    return [{ label: "TOTAL", values: Object.fromEntries(meta.value.columns.filter((c) => c.type !== "text").map((c) => [c.key, s(c.key)])) }];
  }
  return [];
});
const CC_CLS = { MATCH: "text-success", SHORT: "text-danger", OVER: "text-warning-emphasis", NOT_COUNTED: "text-muted" };
const cellClass = (c, r) => (props.kind === "cash-count" && ["diff", "status"].includes(c.key) ? `${CC_CLS[r.status]} fw-semibold${c.key === "diff" ? " text-end" : ""}` : c.key === "b4" && r.buckets?.["90+"] > 0 ? "text-danger fw-semibold" : c.key === "flags" ? "text-nowrap" : null);
const isPreset = (p) => range.from === p.from && range.to === p.to;
</script>

<template>
  <div>
    <div v-if="needsRange" class="card border-0 shadow-sm rounded-4 mb-3">
      <div class="card-body py-2 d-flex flex-wrap align-items-center gap-2">
        <div class="btn-group btn-group-sm flex-wrap" role="group" aria-label="Mabilisang range">
          <button v-for="p in presets" :key="p.key" class="btn" :class="isPreset(p) ? 'btn-primary' : 'btn-outline-primary'" @click="range.from = p.from; range.to = p.to">{{ p.label }}</button>
        </div>
        <input v-model="range.from" type="date" :min="isAudit ? auditMin : undefined" :max="range.to" class="form-control form-control-sm" style="width: 145px;" aria-label="Mula" />
        <span class="small text-muted">–</span>
        <input v-model="range.to" type="date" :min="range.from" :max="today" class="form-control form-control-sm" style="width: 145px;" aria-label="Hanggang" />
      </div>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="isAudit && data?.clamped" class="alert alert-info py-2 small"><i class="bi bi-info-circle me-1"></i>Huling 31 araw lang ang Audit, kaya mula {{ data.minDay }} lang ang ipinapakita.</div>
    <div v-if="kind === 'cash-count' && data?.total" class="row g-2 mb-3">
      <div class="col-6 col-lg-3"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
        <small class="text-muted fw-semibold">Kabuuang kulang</small>
        <div class="fs-5 fw-bold text-danger">{{ formatPeso(data.total.shortage) }}</div>
        <small class="text-muted">{{ data.total.shortDays }} araw</small>
      </div></div></div>
      <div class="col-6 col-lg-3"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
        <small class="text-muted fw-semibold">Kabuuang sobra</small>
        <div class="fs-5 fw-bold text-warning-emphasis">{{ formatPeso(data.total.overage) }}</div>
        <small class="text-muted">{{ data.total.overDays }} araw</small>
      </div></div></div>
      <div class="col-6 col-lg-3"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
        <small class="text-muted fw-semibold">Tugma</small>
        <div class="fs-5 fw-bold text-success">{{ data.total.matchDays }} <small class="fs-6 fw-normal text-muted">/ {{ data.total.countedDays }} araw na nabilang</small></div>
      </div></div></div>
      <div class="col-6 col-lg-3"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
        <small class="text-muted fw-semibold">Hindi nabilang</small>
        <div class="fs-5 fw-bold" :class="data.total.notCounted ? 'text-secondary' : 'text-success'">{{ data.total.notCounted }} araw</div>
      </div></div></div>
    </div>
    <ReportTable :title="meta.title" :icon="meta.icon" :columns="meta.columns" :rows="rows" :foot="foot" :loading="loading"
      :badge="rows.length ? `${rows.length}` : ''" :cell-class="cellClass" :clickable="kind === 'aging'" :empty="kind === 'aging' ? 'Walang customer na may utang ngayon.' : 'Walang datos sa napiling petsa.'"
      :filename="`lpg-${kind}-${needsRange ? `${range.from}_${range.to}` : today}`" :subtitle="needsRange ? `${range.from} hanggang ${range.to}` : `Hanggang ${today}`"
      @row-click="(r) => router.push(`/customers/${r._id}`)" />
    <ReportTable v-if="isAudit" class="mt-3" title="Pagbabago sa discount ng customer" icon="bi-tags" :columns="DISC_COLUMNS" :rows="data?.discountChanges || []" :loading="loading"
      :badge="data?.discountChanges?.length ? `${data.discountChanges.length}` : ''" empty="Walang binagong discount sa napiling petsa." clickable
      :filename="`lpg-discount-history-${range.from}_${range.to}`" :subtitle="`${range.from} hanggang ${range.to}`"
      @row-click="(r) => router.push(`/customers/${r.customer}`)" />
    <ReportTable v-if="kind === 'cash-count'" class="mt-3" title="Kinuha ng may-ari (personal)" icon="bi-person-down" :columns="DRAW_COLUMNS" :rows="data?.draws || []" :loading="loading"
      :foot="data?.draws?.length ? [{ label: 'TOTAL (walang void)', values: { amount: data.total.ownerDraw } }] : []" empty="Walang kinuha ang may-ari sa napiling petsa."
      :filename="`lpg-kinuha-ng-may-ari-${range.from}_${range.to}`" :subtitle="`${range.from} hanggang ${range.to}`" />
    <p v-if="meta.note" class="small text-muted mt-3 mb-0">{{ meta.note }}</p>
  </div>
</template>
