<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../../../services/api.js";
import { scopeParams } from "../../../composables/useReportScope.js";
import StatCard from "./StatCard.vue";
import ReportTable from "./ReportTable.vue";
import { today, thisMonth, thisYear, MONTHS, monthRange, monthLabel, weekday, dayLabel, peso, kg, int, r2, pct, flat, avgRow } from "./shared.js";

// Month to Date (gaya ng WRS): kada araw ng buwan, may TOTAL at DAILY AVG
const mode = ref("month"); // month | range
const sel = reactive({ month: Number(thisMonth.slice(5, 7)), year: thisYear, from: monthRange(thisMonth).from, to: today });
const data = ref(null);
const prev = ref(null); // MTD vs nakaraang buwan (kasalukuyang buwan lang)
const loading = ref(false);
const error = ref("");

const ym = computed(() => `${sel.year}-${String(sel.month).padStart(2, "0")}`);
const range = computed(() => (mode.value === "month" ? monthRange(ym.value) : { from: sel.from, to: sel.to }));
const title = computed(() => (mode.value === "month" ? monthLabel(ym.value) : `${dayLabel(range.value.from)} – ${dayLabel(range.value.to)}, ${range.value.to.slice(0, 4)}`));

async function load() {
  if (range.value.from > today) { error.value = "Wala pang datos para sa buwang iyan."; data.value = null; return; }
  loading.value = true;
  error.value = "";
  try {
    const isCur = mode.value === "month" && ym.value === thisMonth;
    const [r, p] = await Promise.all([
      api.get("/reports/sales", { params: { ...range.value, group: "day", fill: 1, channels: 1, ...scopeParams() } }),
      isCur ? api.get("/reports/period", { params: { period: "mtd", ...scopeParams() } }).catch(() => null) : null,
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
const columns = [
  { key: "key", label: "Petsa", type: "text", get: (r) => dayLabel(r.key), nowrap: true },
  { key: "day", label: "Araw", type: "text", get: (r) => weekday(r.key) },
  { key: "salesCount", label: "Trans.", type: "int" },
  { key: "tanks", label: "Tangke", type: "int", get: tanks },
  { key: "kg", label: "Kg", type: "kg" },
  { key: "revenue", label: "Sales", type: "money" },
  { key: "totalExpenses", label: "Total Exp.", type: "money" },
  { key: "netProfit", label: "Net Profit*", type: "money" },
  { key: "labor", label: "Sahod", type: "money" },
  { key: "expenses", label: "Operations", type: "money" },
  { key: "maintenance", label: "Maintenance", type: "money" },
  { key: "bills", label: "Bills (Daily)", type: "money" },
];
const rows = computed(() => data.value?.rows || []);
const total = computed(() => data.value?.total);
const foot = computed(() => {
  if (!total.value) return [];
  const t = { ...flat(total.value, columns), tanks: tanks(total.value) };
  return [
    { label: "TOTAL", cls: "table-primary", values: t },
    { label: `DAILY AVG (${total.value.openDays} araw)`, cls: "table-success", values: avgRow(t, columns, total.value.openDays) },
  ];
});
const cellClass = (c, r) => (c.key === "netProfit" && r.netProfit < 0 ? "text-danger" : r.key === today && c.key === "key" ? "fw-semibold text-primary" : null);
const ch = (k) => pct(total.value?.[k] || 0, prev.value?.[k] || 0);

const breakdown = computed(() => {
  const t = total.value;
  if (!t) return [];
  return [
    ["Gas / Set", t.gas, "bi-fire"], ["Accessories", t.accessories, "bi-tools"], ["Hulugan", t.installment, "bi-calendar2-week"],
    ["Swap fee", t.swapFee, "bi-arrow-left-right"], ["Delivery fee", t.delivery, "bi-truck"], ["Discount", -t.discount, "bi-tag"],
    ["Deposit in", t.depositIn, "bi-box-arrow-in-down"], ["Deposit refund", -t.depositRefund, "bi-box-arrow-up"],
  ];
});
const units = computed(() => {
  const t = total.value;
  if (!t) return [];
  const tk = tanks(t);
  return [
    ["Avg presyo / tangke", t.avgPricePerTank !== null ? peso(t.avgPricePerTank) : "–"],
    ["Avg puhunan / tangke", t.avgCostPerTank !== null ? peso(t.avgCostPerTank) : "–"],
    ["Avg tubo / tangke", t.avgPricePerTank !== null && t.avgCostPerTank !== null ? peso(r2(t.avgPricePerTank - t.avgCostPerTank)) : "–"],
    ["Benta / kg (gas)", t.kg ? peso(r2(t.gas / t.kg)) : "–"],
    ["Tangke / araw", t.openDays ? (tk / t.openDays).toLocaleString("en-PH", { maximumFractionDigits: 1 }) : "–"],
    ["Benta / transaksyon", t.salesCount ? peso(r2(t.revenue / t.salesCount)) : "–"],
  ];
});
const years = computed(() => Array.from({ length: 6 }, (_, i) => thisYear - i));
</script>

<template>
  <div>
    <div class="card border-0 shadow-sm rounded-4 mb-3">
      <div class="card-body py-2 d-flex flex-wrap align-items-center gap-2">
        <div class="btn-group btn-group-sm" role="group" aria-label="Uri ng range">
          <button class="btn" :class="mode === 'month' ? 'btn-primary' : 'btn-outline-primary'" @click="mode = 'month'">Buwan</button>
          <button class="btn" :class="mode === 'range' ? 'btn-primary' : 'btn-outline-primary'" @click="mode = 'range'">Custom Range</button>
        </div>
        <template v-if="mode === 'month'">
          <select v-model.number="sel.month" class="form-select form-select-sm" style="width: auto;" aria-label="Buwan">
            <option v-for="(m, i) in MONTHS" :key="m" :value="i + 1">{{ m }}</option>
          </select>
          <select v-model.number="sel.year" class="form-select form-select-sm" style="width: auto;" aria-label="Taon">
            <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
          </select>
        </template>
        <template v-else>
          <input v-model="sel.from" type="date" :max="sel.to" class="form-control form-control-sm" style="width: 145px;" aria-label="Mula" />
          <span class="small text-muted">–</span>
          <input v-model="sel.to" type="date" :min="sel.from" :max="today" class="form-control form-control-sm" style="width: 145px;" aria-label="Hanggang" />
        </template>
        <button class="btn btn-primary btn-sm" :disabled="loading" @click="load">
          <span v-if="loading" class="spinner-border spinner-border-sm me-1"></span><i v-else class="bi bi-arrow-repeat me-1"></i>Load
        </button>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

    <template v-if="total">
      <div class="row g-3 mb-4">
        <div class="col-6 col-md-3"><StatCard label="Total Sales" icon="bi-cash-coin" :value="peso(total.revenue)" color="text-primary" :change="prev ? ch('revenue') : null" :sub="prev && ch('revenue') !== null ? 'vs nakaraang buwan' : ''" /></div>
        <div class="col-6 col-md-3"><StatCard label="Total Expenses" icon="bi-wallet2" :value="peso(total.totalExpenses)" color="text-danger" :change="prev ? ch('totalExpenses') : null" invert /></div>
        <div class="col-6 col-md-3"><StatCard label="Net Profit*" icon="bi-graph-up-arrow" :value="peso(total.netProfit)" :color="total.netProfit < 0 ? 'text-danger' : 'text-success'" :change="prev ? ch('netProfit') : null" /></div>
        <div class="col-6 col-md-3"><StatCard label="Kg na naibenta" icon="bi-speedometer2" :value="kg(total.kg)" color="text-info" :change="prev ? ch('kg') : null" :sub="`${int(total.salesCount)} trans.`" /></div>
      </div>

      <ReportTable class="mb-4" :title="`Daily Breakdown — ${title}`" icon="bi-calendar3" :badge="`${total.openDays} bukas na araw`"
        :columns="columns" :rows="rows" :foot="foot" :loading="loading" :cell-class="cellClass"
        :filename="`lpg-mtd-${range.from}_${range.to}`" :subtitle="`${range.from} hanggang ${range.to}`" />

      <div class="section-label">Sales Breakdown ({{ mode === 'month' ? 'MTD' : 'Range' }})</div>
      <div class="row g-3 mb-4">
        <div v-for="b in breakdown" :key="b[0]" class="col-6 col-md-3">
          <StatCard :label="b[0]" :icon="b[2]" :value="peso(b[1])" :color="b[1] < 0 ? 'text-danger' : 'text-dark'" />
        </div>
        <div v-for="c in [['walkin', 'Walk-in', 'bi-shop'], ['delivery', 'Delivery', 'bi-truck']]" :key="c[0]" class="col-6">
          <StatCard :label="c[1]" :icon="c[2]" :value="peso(data.channels[c[0]].revenue)" color="text-primary"
            :sub="`${int(data.channels[c[0]].count)} order · ${int(data.channels[c[0]].tanks)} tangke`" />
        </div>
      </div>

      <div class="section-label">Per-unit Average</div>
      <div class="row g-3">
        <div v-for="u in units" :key="u[0]" class="col-6 col-md-4 col-xl-2"><StatCard :label="u[0]" :value="u[1]" color="text-dark" /></div>
      </div>
      <p class="small text-muted mt-3 mb-0">* Net Profit = (Benta − Puhunan) − Expenses − Maintenance − Sahod − Bills (hinati kada bukas na araw). Ang DAILY AVG ay hinati sa mga araw na may benta.</p>
    </template>
  </div>
</template>
