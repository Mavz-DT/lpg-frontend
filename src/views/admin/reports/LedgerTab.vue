<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import { useRouter } from "vue-router";
import api, { errMsg } from "../../../services/api.js";
import ReportTable from "./ReportTable.vue";
import { formatPeso } from "../../../composables/useMoney.js";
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
const range = reactive({ from: monthStart, to: today });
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
      { key: "ownerDeducted", label: "Bawas (Owner)", type: "money" },
      { key: "cashOnHand", label: "Cash sa kaha", type: "money" },
      { key: "newCredit", label: "Bagong utang", type: "money" },
    ],
    note: "Cash sa kaha = cash na natanggap (benta, bayad, hulog, remit ng rider) − refund − ibinayad mula sa kaha (supplier, expenses, bills, sahod/bale) − 'Bawas (Owner)' na naka-ON sa Summary Calculations. Hanggang 120 araw kada range.",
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
const meta = computed(() => META[props.kind]);
const rows = computed(() => data.value?.rows || []);
const foot = computed(() => {
  if (!data.value || !rows.value.length) return [];
  if (props.kind === "cash") return [{ label: "TOTAL", values: flat(data.value.total, meta.value.columns) }];
  if (props.kind === "aging") return [{ label: "TOTAL", values: flat({ balance: data.value.total, buckets: data.value.totals }, meta.value.columns) }];
  if (props.kind === "cashiers") {
    const s = (k) => Math.round(rows.value.reduce((t, r) => t + (r[k] || 0), 0) * 100) / 100;
    return [{ label: "TOTAL", values: Object.fromEntries(meta.value.columns.filter((c) => c.type !== "text").map((c) => [c.key, s(c.key)])) }];
  }
  return [];
});
const cellClass = (c, r) => (c.key === "b4" && r.buckets?.["90+"] > 0 ? "text-danger fw-semibold" : c.key === "flags" ? "text-nowrap" : null);
const isPreset = (p) => range.from === p.from && range.to === p.to;
</script>

<template>
  <div>
    <div v-if="needsRange" class="card border-0 shadow-sm rounded-4 mb-3">
      <div class="card-body py-2 d-flex flex-wrap align-items-center gap-2">
        <div class="btn-group btn-group-sm flex-wrap" role="group" aria-label="Mabilisang range">
          <button v-for="p in PRESETS" :key="p.key" class="btn" :class="isPreset(p) ? 'btn-primary' : 'btn-outline-primary'" @click="range.from = p.from; range.to = p.to">{{ p.label }}</button>
        </div>
        <input v-model="range.from" type="date" :max="range.to" class="form-control form-control-sm" style="width: 145px;" aria-label="Mula" />
        <span class="small text-muted">–</span>
        <input v-model="range.to" type="date" :min="range.from" :max="today" class="form-control form-control-sm" style="width: 145px;" aria-label="Hanggang" />
      </div>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <ReportTable :title="meta.title" :icon="meta.icon" :columns="meta.columns" :rows="rows" :foot="foot" :loading="loading"
      :badge="rows.length ? `${rows.length}` : ''" :cell-class="cellClass" :clickable="kind === 'aging'" :empty="kind === 'aging' ? 'Walang customer na may utang ngayon.' : 'Walang datos sa napiling petsa.'"
      :filename="`lpg-${kind}-${needsRange ? `${range.from}_${range.to}` : today}`" :subtitle="needsRange ? `${range.from} hanggang ${range.to}` : `Hanggang ${today}`"
      @row-click="(r) => router.push(`/customers/${r._id}`)" />
    <p v-if="meta.note" class="small text-muted mt-3 mb-0">{{ meta.note }}</p>
  </div>
</template>
