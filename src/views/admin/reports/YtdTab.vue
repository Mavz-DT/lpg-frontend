<script setup>
import { ref, computed, onMounted } from "vue";
import api, { errMsg } from "../../../services/api.js";
import { scopeParams } from "../../../composables/useReportScope.js";
import StatCard from "./StatCard.vue";
import ReportTable from "./ReportTable.vue";
import { thisYear, MONTHS, yearRange, peso, kg, int, r2, pct, flat } from "./shared.js";

// Year to Date (gaya ng WRS): kada buwan, may GRAND TOTAL; Total o Daily Average
const year = ref(thisYear);
const view = ref("total"); // total | avg
const data = ref(null);
const prev = ref(null);
const loading = ref(false);
const error = ref("");

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const [r, p] = await Promise.all([
      api.get("/reports/sales", { params: { ...yearRange(year.value), group: "month", fill: 1, ...scopeParams() } }),
      year.value === thisYear ? api.get("/reports/period", { params: { period: "ytd", ...scopeParams() } }).catch(() => null) : null,
    ]);
    data.value = r.data;
    prev.value = p?.data?.previous || null;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const tanks = (r) => (r.qty ? r.qty.REFILL + r.qty.SWAP + r.qty.NEW_SET + r.qty.BORROW + r.qty.INSTALLMENT : 0);
// Sa "Daily Average": hinahati ang bawat halaga sa bukas na araw ng buwan
const per = (r, v) => (view.value === "avg" ? (r.openDays ? r2(v / r.openDays) : 0) : v);
const NUM = [
  ["salesCount", "Trans.", "int", (r) => r.salesCount], ["tanks", "Tangke", "int", tanks], ["kg", "Kg", "kg", (r) => r.kg],
  ["revenue", "Sales", "money", (r) => r.revenue], ["totalExpenses", "Total Exp.", "money", (r) => r.totalExpenses],
  ["netProfit", "Net Profit*", "money", (r) => r.netProfit], ["labor", "Sahod", "money", (r) => r.labor],
  ["expenses", "Operations", "money", (r) => r.expenses], ["maintenance", "Maint.", "money", (r) => r.maintenance], ["bills", "Bills", "money", (r) => r.bills],
];
const columns = computed(() => [
  { key: "key", label: "Buwan", type: "text", get: (r) => MONTHS[Number(r.key.slice(5, 7)) - 1], nowrap: true },
  { key: "openDays", label: "Open Days", type: "int" },
  ...NUM.map(([key, label, type, f]) => ({ key, label, type: view.value === "avg" && type === "int" ? "kg" : type, get: (r) => per(r, f(r)) })),
]);
const rows = computed(() => data.value?.rows || []);
const total = computed(() => data.value?.total);
const foot = computed(() => (total.value ? [{ label: view.value === "avg" ? "GRAND AVG / ARAW" : "GRAND TOTAL", cls: "table-primary", values: flat(total.value, columns.value) }] : []));
const cellClass = (c, r) => (c.key === "netProfit" && r.netProfit < 0 ? "text-danger" : null);
const ch = (k) => pct(total.value?.[k] || 0, prev.value?.[k] || 0);
const years = computed(() => Array.from({ length: 6 }, (_, i) => thisYear - i));
</script>

<template>
  <div>
    <div class="card border-0 shadow-sm rounded-4 mb-3">
      <div class="card-body py-2 d-flex flex-wrap align-items-center gap-2">
        <select v-model.number="year" class="form-select form-select-sm" style="width: auto;" aria-label="Taon">
          <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
        </select>
        <button class="btn btn-primary btn-sm" :disabled="loading" @click="load">
          <span v-if="loading" class="spinner-border spinner-border-sm me-1"></span><i v-else class="bi bi-arrow-repeat me-1"></i>Load
        </button>
        <div class="btn-group btn-group-sm ms-md-auto" role="group" aria-label="Uri ng halaga">
          <button class="btn" :class="view === 'total' ? 'btn-primary' : 'btn-outline-primary'" @click="view = 'total'">Total</button>
          <button class="btn" :class="view === 'avg' ? 'btn-primary' : 'btn-outline-primary'" @click="view = 'avg'">Daily Average</button>
        </div>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

    <template v-if="total">
      <div class="row g-3 mb-4">
        <div class="col-6 col-md-3"><StatCard label="YTD Sales" icon="bi-cash-coin" :value="peso(total.revenue)" color="text-primary" :change="prev ? ch('revenue') : null" :sub="prev && ch('revenue') !== null ? 'vs nakaraang taon' : ''" /></div>
        <div class="col-6 col-md-3"><StatCard label="YTD Expenses" icon="bi-wallet2" :value="peso(total.totalExpenses)" color="text-danger" :change="prev ? ch('totalExpenses') : null" invert /></div>
        <div class="col-6 col-md-3"><StatCard label="YTD Net Profit*" icon="bi-graph-up-arrow" :value="peso(total.netProfit)" :color="total.netProfit < 0 ? 'text-danger' : 'text-success'" :change="prev ? ch('netProfit') : null" /></div>
        <div class="col-6 col-md-3"><StatCard label="YTD Kg" icon="bi-speedometer2" :value="kg(total.kg)" color="text-info" :change="prev ? ch('kg') : null" :sub="`${int(total.openDays)} bukas na araw`" /></div>
      </div>

      <ReportTable :title="`Monthly Summary — ${year}`" icon="bi-calendar-range" :badge="view === 'avg' ? 'Daily Average' : 'Total'"
        :columns="columns" :rows="rows" :foot="foot" :loading="loading" :cell-class="cellClass"
        :filename="`lpg-ytd-${year}${view === 'avg' ? '-avg' : ''}`" :subtitle="`Taon ${year}${view === 'avg' ? ' (average kada bukas na araw)' : ''}`" />
      <p class="small text-muted mt-3 mb-0">* Net Profit = (Benta − Puhunan) − Expenses − Maintenance − Sahod − Bills. Open Days = mga araw na may benta.</p>
    </template>
  </div>
</template>
