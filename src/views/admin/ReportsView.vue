<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import { useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";
import { saleNoLabel } from "../../utils/receipt.js";
import { exportCsv, exportPdf, formatCell, cellValue } from "../../utils/exportReport.js";

// Reports (ADMIN). Galing sa DailySummary ang karamihan — mabilis kahit malaki ang data.
const router = useRouter();
const auth = useAuthStore();
const today = businessDay();

const TABS = [
  { key: "sales", label: "Benta", icon: "bi-graph-up" },
  { key: "products", label: "Kada Product", icon: "bi-box" },
  { key: "cash", label: "Cash", icon: "bi-cash-stack" },
  { key: "aging", label: "Utang Aging", icon: "bi-hourglass-split" },
  { key: "cashiers", label: "Cashiers", icon: "bi-person-badge" },
  { key: "exceptions", label: "Audit", icon: "bi-shield-exclamation" },
];
const tab = ref("sales");

// ===== Range =====
const addDays = (d, n) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const monthStart = `${today.slice(0, 7)}-01`;
const prevMonthStart = `${addDays(monthStart, -1).slice(0, 7)}-01`;
const PRESETS = [
  { key: "today", label: "Ngayon", from: today, to: today },
  { key: "month", label: "Ngayong buwan", from: monthStart, to: today },
  { key: "prev", label: "Nakaraang buwan", from: prevMonthStart, to: addDays(monthStart, -1) },
  { key: "year", label: "Ngayong taon", from: `${today.slice(0, 4)}-01-01`, to: today },
];
const range = reactive({ from: monthStart, to: today, group: "day" });
const applyPreset = (p) => { range.from = p.from; range.to = p.to; range.group = p.key === "year" ? "month" : "day"; };
const needsRange = computed(() => !["aging"].includes(tab.value));

// ===== Data =====
const data = ref(null);
const period = ref({ mtd: null, ytd: null });
const loading = ref(false);
const error = ref("");

const ENDPOINT = {
  sales: () => api.get("/reports/sales", { params: { from: range.from, to: range.to, group: range.group } }),
  products: () => api.get("/reports/products", { params: { from: range.from, to: range.to } }),
  cash: () => api.get("/reports/cash", { params: { from: range.from, to: range.to } }),
  aging: () => api.get("/reports/aging"),
  cashiers: () => api.get("/reports/cashiers", { params: { from: range.from, to: range.to } }),
  exceptions: () => api.get("/reports/exceptions", { params: { from: range.from, to: range.to } }),
};
async function load() {
  loading.value = true;
  error.value = "";
  data.value = null;
  try {
    data.value = (await ENDPOINT[tab.value]()).data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
watch([tab, () => range.from, () => range.to, () => range.group], load);

const change = (c, p) => (p ? Math.round(((c - p) / p) * 100) : null);
const shortDay = (d, withYear) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
const shortRange = (a, b) => `${shortDay(a)}–${shortDay(b, true)}`;

// ===== Columns kada tab (iisang depinisyon para sa table, CSV, at PDF) =====
const COLUMNS = {
  sales: [
    { key: "key", label: "Petsa / Buwan", type: "text" },
    { key: "salesCount", label: "Benta (#)", type: "int" },
    { key: "revenue", label: "Benta (₱)", type: "money" },
    { key: "gas", label: "Gas/Set", type: "money" },
    { key: "accessories", label: "Accessories", type: "money" },
    { key: "installment", label: "Hulugan (tangke)", type: "money" },
    { key: "swapFee", label: "Swap fee", type: "money" },
    { key: "delivery", label: "Delivery", type: "money" },
    { key: "discount", label: "Discount", type: "money" },
    { key: "kg", label: "Kg", type: "kg" },
    { key: "depositIn", label: "Deposit in", type: "money" },
    { key: "depositRefund", label: "Deposit refund", type: "money" },
    { key: "profit", label: "Tubo*", type: "money" },
    { key: "expenses", label: "Expenses", type: "money" },
    { key: "maintenance", label: "Maintenance", type: "money" },
    { key: "labor", label: "Sahod", type: "money" },
    { key: "bills", label: "Bills (daily)", type: "money" },
    { key: "netProfit", label: "Net kita*", type: "money" },
  ],
  products: [
    { key: "label", label: "Product", type: "text", get: (r) => `${r.brand} ${r.size}` },
    { key: "refill", label: "Refill", type: "int", get: (r) => r.byType?.REFILL },
    { key: "swap", label: "Swap", type: "int", get: (r) => r.byType?.SWAP },
    { key: "newset", label: "New Set", type: "int", get: (r) => r.byType?.NEW_SET },
    { key: "borrow", label: "Borrow", type: "int", get: (r) => r.byType?.BORROW },
    { key: "return", label: "Return", type: "int", get: (r) => r.byType?.RETURN },
    { key: "accessory", label: "Accessory (pcs)", type: "int", get: (r) => r.byType?.ACCESSORY },
    { key: "installmentQty", label: "Hulugan", type: "int", get: (r) => r.byType?.INSTALLMENT },
    { key: "kg", label: "Kg", type: "kg" },
    { key: "revenue", label: "Benta (₱)", type: "money" },
    { key: "cost", label: "Puhunan*", type: "money" },
    { key: "profit", label: "Tubo*", type: "money" },
  ],
  cash: [
    { key: "day", label: "Petsa", type: "text" },
    { key: "sc", label: "Benta: Cash", type: "money", get: (r) => r.salePaid?.CASH },
    { key: "sg", label: "Benta: GCash", type: "money", get: (r) => r.salePaid?.GCASH },
    { key: "sb", label: "Benta: Bank", type: "money", get: (r) => r.salePaid?.BANK },
    { key: "pc", label: "Bayad: Cash", type: "money", get: (r) => r.payments?.CASH },
    { key: "pg", label: "Bayad: GCash", type: "money", get: (r) => r.payments?.GCASH },
    { key: "pb", label: "Bayad: Bank", type: "money", get: (r) => r.payments?.BANK },
    { key: "hc", label: "Hulog: Cash", type: "money", get: (r) => r.installmentPaid?.CASH },
    { key: "hn", label: "Hulog: GCash/Bank", type: "money", get: (r) => (r.installmentPaid ? Math.round(((r.installmentPaid.GCASH || 0) + (r.installmentPaid.BANK || 0)) * 100) / 100 : 0) },
    // Kasama sa "Cash sa kaha" ang naiabot ng rider — dapat makita para sumakto ang row
    { key: "remitted", label: "Remit ng rider", type: "money" },
    { key: "cashRefund", label: "Refund (cash)", type: "money" },
    { key: "spc", label: "Supplier mula kaha: Cash", type: "money", get: (r) => r.supplierPaid?.CASH },
    { key: "spn", label: "Supplier mula kaha: GCash/Bank", type: "money", get: (r) => (r.supplierPaid ? Math.round(((r.supplierPaid.GCASH || 0) + (r.supplierPaid.BANK || 0)) * 100) / 100 : 0) },
    { key: "epc", label: "Expenses mula kaha: Cash", type: "money", get: (r) => r.expensePaid?.CASH },
    { key: "bpc", label: "Bills mula kaha: Cash", type: "money", get: (r) => r.billPaid?.CASH },
    { key: "ppc", label: "Sahod/bale mula kaha: Cash", type: "money", get: (r) => r.payrollPaid?.CASH },
    { key: "cashOnHand", label: "Cash sa kaha", type: "money" },
    { key: "newCredit", label: "Bagong utang", type: "money" },
  ],
  aging: [
    { key: "name", label: "Customer", type: "text" },
    { key: "contactNumber", label: "Contact", type: "text" },
    { key: "balance", label: "Utang", type: "money" },
    { key: "b1", label: "0-30 araw", type: "money", get: (r) => r.buckets?.["0–30"] },
    { key: "b2", label: "31-60", type: "money", get: (r) => r.buckets?.["31–60"] },
    { key: "b3", label: "61-90", type: "money", get: (r) => r.buckets?.["61–90"] },
    { key: "b4", label: "90+", type: "money", get: (r) => r.buckets?.["90+"] },
    { key: "daysOldest", label: "Pinakaluma (araw)", type: "int" },
  ],
  cashiers: [
    { key: "cashier", label: "Cashier", type: "text" },
    { key: "sales", label: "Benta (#)", type: "int" },
    { key: "voided", label: "Voided", type: "int" },
    { key: "revenue", label: "Benta (₱)", type: "money" },
    { key: "collected", label: "Natanggap sa benta", type: "money" },
    { key: "discounts", label: "Discounts", type: "money" },
    { key: "payments", label: "Bayad (#)", type: "int" },
    { key: "paymentAmount", label: "Bayad (₱)", type: "money" },
  ],
  exceptions: [
    { key: "no", label: "#", type: "text", get: (r) => saleNoLabel(r.saleNo) },
    { key: "date", label: "Kailan", type: "text", get: (r) => new Date(r.saleDate).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }) },
    { key: "customerName", label: "Customer", type: "text" },
    { key: "cashier", label: "Cashier", type: "text" },
    { key: "flags", label: "Uri", type: "text", get: (r) => r.flags.map((f) => FLAG[f]).join(", ") },
    { key: "detail", label: "Detalye", type: "text", get: (r) => detail(r) },
  ],
};
const FLAG = { VOIDED: "Voided", DISCOUNT: "Discount", PRICE_OVERRIDE: "Binagong presyo", STOCK_CORRECTION: "Stock correction" };
const detail = (r) => [
  r.status === "VOIDED" ? `Void ni ${r.voidedByName}: ${r.voidReason}` : "",
  r.discount > 0 ? `Discount ${formatPeso(r.discount)} (${r.discountReason})` : "",
  ...r.overrides.map((o) => `${o.label} ×${o.qty}: ${formatPeso(o.listPrice)} → ${formatPeso(o.unitPrice)}`),
].filter(Boolean).join(" · ");

const columns = computed(() => COLUMNS[tab.value]);
const rows = computed(() => {
  if (!data.value) return [];
  return data.value.rows || [];
});
const totalRow = computed(() => {
  if (!data.value) return null;
  if (tab.value === "sales") return { key: "KABUUAN", ...data.value.total };
  if (tab.value === "cash") return { day: "KABUUAN", ...data.value.total };
  if (tab.value === "aging") return { name: "KABUUAN", balance: data.value.total, buckets: data.value.totals };
  if (tab.value === "products") {
    const sum = (f) => Math.round(rows.value.reduce((s, r) => s + (Number(cellValue(COLUMNS.products.find((c) => c.key === f), r)) || 0), 0) * 100) / 100;
    return { brand: "KABUUAN", size: "", byType: { REFILL: sum("refill"), SWAP: sum("swap"), NEW_SET: sum("newset"), BORROW: sum("borrow"), RETURN: sum("return"), ACCESSORY: sum("accessory"), INSTALLMENT: sum("installmentQty") }, kg: sum("kg"), revenue: sum("revenue"), cost: sum("cost"), profit: sum("profit") };
  }
  return null;
});
const isNum = (c) => ["money", "int", "kg", "pct"].includes(c.type);
const subtitle = computed(() => (needsRange.value ? `${range.from} hanggang ${range.to}` : `Hanggang ${today}`));

const doCsv = () => exportCsv(`lpg-${tab.value}-${range.from}_${range.to}`, columns.value, rows.value, totalRow.value);
const exporting = ref(false);
async function doPdf() {
  exporting.value = true;
  try {
    await exportPdf({
      filename: `lpg-${tab.value}-${range.from}_${range.to}`,
      title: `Report: ${TABS.find((t) => t.key === tab.value).label}`,
      subtitle: subtitle.value,
      businessName: auth.businessName,
      columns: columns.value,
      rows: rows.value,
      totalRow: totalRow.value,
      landscape: columns.value.length > 7,
    });
  } catch (e) {
    error.value = `Hindi magawa ang PDF: ${e.message}`;
  } finally {
    exporting.value = false;
  }
}

onMounted(async () => {
  load();
  try {
    const [m, y] = await Promise.all([api.get("/reports/period", { params: { period: "mtd" } }), api.get("/reports/period", { params: { period: "ytd" } })]);
    period.value = { mtd: m.data, ytd: y.data };
  } catch { /* hindi kritikal */ }
});
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-graph-up me-2 text-primary"></i>Reports</h5>
        <small class="text-muted">Ang "Benta" ay gas/set + accessories + hulugan (downpayment at hulog) + swap fee + delivery − discount (hindi kasama ang deposit)</small>
      </div>
    </div>

    <!-- MTD / YTD -->
    <div class="row g-2 mb-3">
      <div v-for="(p, k) in period" :key="k" class="col-12 col-md-6">
        <div v-if="p" class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <div class="small"><span class="fw-semibold">{{ p.period }}</span> <span class="text-muted">· {{ shortRange(p.current.from, p.current.to) }} vs {{ shortRange(p.previous.from, p.previous.to) }}</span></div>
          <div class="d-flex flex-wrap gap-4 mt-1">
            <div v-for="m in [['revenue', 'Benta', formatPeso], ['kg', 'Kg', (v) => `${v.toLocaleString('en-PH', { maximumFractionDigits: 1 })}`], ['profit', 'Tubo*', formatPeso], ['netProfit', 'Net kita*', formatPeso]]" :key="m[0]">
              <div class="fw-bold">{{ m[2](p.current[m[0]]) }}</div>
              <small class="text-muted">{{ m[1] }}
                <template v-if="change(p.current[m[0]], p.previous[m[0]]) !== null">
                  · <span :class="change(p.current[m[0]], p.previous[m[0]]) >= 0 ? 'text-success' : 'text-danger'">
                    {{ change(p.current[m[0]], p.previous[m[0]]) >= 0 ? "▲" : "▼" }} {{ Math.abs(change(p.current[m[0]], p.previous[m[0]])) }}%</span>
                </template>
              </small>
            </div>
          </div>
        </div></div>
      </div>
    </div>

    <ul class="nav nav-tabs small flex-nowrap overflow-auto">
      <li v-for="t in TABS" :key="t.key" class="nav-item">
        <button class="nav-link text-nowrap" :class="{ active: tab === t.key }" @click="tab = t.key"><i :class="['bi', t.icon, 'me-1']"></i>{{ t.label }}</button>
      </li>
    </ul>

    <div class="card border-0 shadow-sm rounded-top-0">
      <div class="card-body p-0">
        <!-- Filters (isang hanay sa itaas) -->
        <div class="d-flex flex-wrap gap-2 align-items-center p-2 border-bottom">
          <template v-if="needsRange">
            <div class="btn-group btn-group-sm flex-wrap">
              <button v-for="p in PRESETS" :key="p.key" class="btn btn-outline-secondary"
                :class="{ active: range.from === p.from && range.to === p.to }" @click="applyPreset(p)">{{ p.label }}</button>
            </div>
            <input v-model="range.from" type="date" :max="range.to" class="form-control form-control-sm" style="width: 145px;" aria-label="Mula" />
            <span class="small text-muted">–</span>
            <input v-model="range.to" type="date" :min="range.from" :max="today" class="form-control form-control-sm" style="width: 145px;" aria-label="Hanggang" />
            <select v-if="tab === 'sales'" v-model="range.group" class="form-select form-select-sm" style="width: auto;" aria-label="Pangkat">
              <option value="day">Kada araw</option>
              <option value="month">Kada buwan</option>
            </select>
          </template>
          <span v-else class="small text-muted">Kasalukuyang utang, hinati ayon sa tagal (ang bayad ay pambayad sa pinakamatandang utang)</span>
          <div class="ms-auto d-flex gap-2">
            <button class="btn btn-outline-success btn-sm" :disabled="!rows.length" @click="doCsv"><i class="bi bi-filetype-csv me-1"></i>CSV</button>
            <button class="btn btn-outline-danger btn-sm" :disabled="!rows.length || exporting" @click="doPdf">
              <span v-if="exporting" class="spinner-border spinner-border-sm me-1"></span><i v-else class="bi bi-filetype-pdf me-1"></i>PDF
            </button>
          </div>
        </div>

        <div v-if="error" class="alert alert-danger py-2 small m-2">{{ error }}</div>
        <div v-if="loading" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
        <div v-else-if="data && !rows.length" class="text-center text-muted py-5 small">Walang datos sa range na ito.</div>
        <div v-else-if="data" class="table-responsive">
          <table class="table table-sm table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr><th v-for="c in columns" :key="c.key" :class="{ 'text-end': isNum(c) }" class="text-nowrap">{{ c.label }}</th></tr>
            </thead>
            <tbody>
              <tr v-for="(r, i) in rows" :key="i" :role="tab === 'aging' ? 'button' : null"
                @click="tab === 'aging' && router.push(`/customers/${r._id}`)">
                <td v-for="c in columns" :key="c.key" :class="{ 'text-end text-nowrap': isNum(c), 'text-nowrap': ['key', 'day', 'no', 'date'].includes(c.key), 'text-danger': c.key === 'b4' && cellValue(c, r) > 0 }">
                  {{ formatCell(c, cellValue(c, r)) }}
                </td>
              </tr>
            </tbody>
            <tfoot v-if="totalRow" class="table-light fw-bold">
              <tr><td v-for="c in columns" :key="c.key" :class="{ 'text-end text-nowrap': isNum(c) }">{{ formatCell(c, cellValue(c, totalRow)) }}</td></tr>
            </tfoot>
          </table>
        </div>
        <div v-if="['sales', 'products'].includes(tab)" class="small text-muted px-3 py-2 border-top">
          * Tubo/Puhunan: mula lang sa mga benta na may nakatalang puhunan (Price Update). Hindi pa ibinabawas ang discount at delivery sa tubo kada product.
          Net kita = Tubo − Daily Expenses − Monthly Bills (hinati sa operating days; walang bills sa araw na sarado).
        </div>
      </div>
    </div>
  </div>
</template>
