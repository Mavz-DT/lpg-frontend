<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../../../services/api.js";
import { scopeParams } from "../../../composables/useReportScope.js";
import LineChart from "../../../components/charts/LineChart.vue";
import ColumnChart from "../../../components/charts/ColumnChart.vue";
import { thisMonth, thisYear, MONTHS, MONTHS_SHORT, monthRange, yearRange, monthLabel, dayLabel, peso } from "./shared.js";

// Charts (gaya ng WRS): Sales / Expenses / Net Profit kada araw + buwanang benta at kg ng taon
const sel = reactive({ month: Number(thisMonth.slice(5, 7)), year: thisYear });
const daily = ref(null);
const monthly = ref(null);
const loading = ref(false);
const error = ref("");
const ym = computed(() => `${sel.year}-${String(sel.month).padStart(2, "0")}`);

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const [d, m] = await Promise.all([
      api.get("/reports/sales", { params: { ...monthRange(ym.value), group: "day", fill: 1, ...scopeParams() } }),
      api.get("/reports/sales", { params: { ...yearRange(sel.year), group: "month", fill: 1, ...scopeParams() } }),
    ]);
    daily.value = d.data;
    monthly.value = m.data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const dRows = computed(() => daily.value?.rows || []);
const series = computed(() => [
  { name: "Sales", values: dRows.value.map((r) => r.revenue) },
  { name: "Expenses", values: dRows.value.map((r) => r.totalExpenses) },
  { name: "Net Profit", values: dRows.value.map((r) => r.netProfit) },
]);
const mRows = computed(() => monthly.value?.rows || []);
const mLabel = (k) => MONTHS_SHORT[Number(k.slice(5, 7)) - 1];
const years = computed(() => Array.from({ length: 6 }, (_, i) => thisYear - i));
const kgFmt = (v) => `${Number(v || 0).toLocaleString("en-PH", { maximumFractionDigits: 1 })} kg`;
</script>

<template>
  <div>
    <div class="card border-0 shadow-sm rounded-4 mb-3">
      <div class="card-body py-2 d-flex flex-wrap align-items-center gap-2">
        <select v-model.number="sel.month" class="form-select form-select-sm" style="width: auto;" aria-label="Buwan">
          <option v-for="(m, i) in MONTHS" :key="m" :value="i + 1">{{ m }}</option>
        </select>
        <select v-model.number="sel.year" class="form-select form-select-sm" style="width: auto;" aria-label="Taon">
          <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
        </select>
        <button class="btn btn-primary btn-sm" :disabled="loading" @click="load">
          <span v-if="loading" class="spinner-border spinner-border-sm me-1"></span><i v-else class="bi bi-arrow-repeat me-1"></i>Load
        </button>
      </div>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

    <div v-if="daily" class="card shadow-sm border-0 rounded-4 mb-4">
      <div class="card-header bg-white py-2 px-3 fw-semibold text-primary rounded-top-4"><i class="bi bi-graph-up me-2"></i>Daily Sales, Expenses at Net Profit — {{ monthLabel(ym) }}</div>
      <div class="card-body">
        <LineChart :labels="dRows.map((r) => r.key.slice(8, 10).replace(/^0/, ''))" :titles="dRows.map((r) => dayLabel(r.key))"
          :series="series" :format="peso" :aria-label="`Sales, expenses at net profit kada araw ng ${monthLabel(ym)}`" />
      </div>
    </div>

    <div v-if="monthly" class="row g-3">
      <div class="col-12 col-lg-6">
        <div class="card shadow-sm border-0 rounded-4 h-100">
          <div class="card-header bg-white py-2 px-3 fw-semibold text-primary rounded-top-4"><i class="bi bi-bar-chart me-2"></i>Buwanang Sales — {{ sel.year }}</div>
          <div class="card-body"><ColumnChart :data="mRows.map((r) => ({ label: mLabel(r.key), title: monthLabel(r.key), value: r.revenue }))" :format="peso" :aria-label="`Sales kada buwan ng ${sel.year}`" /></div>
        </div>
      </div>
      <div class="col-12 col-lg-6">
        <div class="card shadow-sm border-0 rounded-4 h-100">
          <div class="card-header bg-white py-2 px-3 fw-semibold text-primary rounded-top-4"><i class="bi bi-speedometer2 me-2"></i>Buwanang Kg — {{ sel.year }}</div>
          <div class="card-body"><ColumnChart :data="mRows.map((r) => ({ label: mLabel(r.key), title: monthLabel(r.key), value: r.kg }))" :format="kgFmt" :aria-label="`Kg kada buwan ng ${sel.year}`" /></div>
        </div>
      </div>
    </div>
  </div>
</template>
