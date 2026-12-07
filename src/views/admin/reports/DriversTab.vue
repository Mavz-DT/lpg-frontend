<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../../../services/api.js";
import StatCard from "./StatCard.vue";
import ReportTable from "./ReportTable.vue";
import { saleNoLabel } from "../../../utils/receipt.js";
import { today, thisMonth, thisYear, MONTHS, monthRange, yearRange, monthLabel, dayLabel, weekday, peso, int, flat } from "./shared.js";

// Drivers (gaya ng WRS): mga na-deliver kada rider — Daily / MTD / YTD
const period = ref("daily"); // daily | mtd | ytd
const sel = reactive({ day: today, month: Number(thisMonth.slice(5, 7)), year: thisYear, rider: "" });
const view = ref("summary"); // summary | detail
const data = ref(null);
const loading = ref(false);
const error = ref("");

const ym = computed(() => `${sel.year}-${String(sel.month).padStart(2, "0")}`);
const range = computed(() => (period.value === "daily" ? { from: sel.day, to: sel.day } : period.value === "mtd" ? monthRange(ym.value) : yearRange(sel.year)));
const label = computed(() => (period.value === "daily" ? `${weekday(sel.day)}, ${dayLabel(sel.day)}` : period.value === "mtd" ? monthLabel(ym.value) : String(sel.year)));

async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = (await api.get("/reports/drivers", { params: { ...range.value, ...(sel.rider ? { rider: sel.rider } : {}) } })).data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const sumCols = [
  { key: "riderName", label: "Driver", type: "text", nowrap: true },
  { key: "deliveries", label: "Deliveries", type: "int", get: (r) => r.totals?.deliveries ?? r.deliveries },
  { key: "tanks", label: "Tangke", type: "int", get: (r) => r.totals?.tanks ?? r.tanks },
  { key: "kg", label: "Kg", type: "kg", get: (r) => r.totals?.kg ?? r.kg },
  { key: "sales", label: "Sales", type: "money", get: (r) => r.totals?.sales ?? r.sales },
  { key: "deliveryFee", label: "Delivery fee", type: "money", get: (r) => r.totals?.deliveryFee ?? r.deliveryFee },
  { key: "collected", label: "COD nakolekta", type: "money", get: (r) => r.totals?.collected ?? r.collected },
  { key: "remitted", label: "Remitted", type: "money", get: (r) => r.totals?.remitted ?? r.remitted },
  { key: "shortage", label: "Kulang", type: "money", get: (r) => r.totals?.shortage ?? r.shortage },
  { key: "totalRemittance", label: "Total Remittance", type: "money", get: (r) => r.totals?.totalRemittance ?? r.totalRemittance },
  { key: "failed", label: "Failed", type: "int" },
];
// Mga bahagi ng Total Remittance (mula sa Summary Calculations)
const PART_LABEL = { settledRemittance: "Settled Remittance", settledBalance: "Settled Balance", unsettledRemittance: "Unsettled Remittance", partialPayments: "Partial Payments" };
const parts = computed(() => Object.entries(data.value?.totalRemittanceParts || {}).filter(([, on]) => on).map(([k]) => PART_LABEL[k]));
const riders = computed(() => data.value?.riders || []);
const sumFoot = computed(() => (data.value && riders.value.length ? [{ label: "TOTAL", values: flat(data.value.total, sumCols) }] : []));

const dayCols = [
  { key: "day", label: "Petsa", type: "text", get: (r) => `${dayLabel(r.day)} (${weekday(r.day)})`, nowrap: true },
  ...sumCols.slice(1, -1),
];
const delCols = [
  { key: "time", label: "Oras", type: "text", get: (r) => (r.deliveredAt ? new Date(r.deliveredAt).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" }) : ""), nowrap: true },
  { key: "no", label: "#", type: "text", get: (r) => saleNoLabel(r.saleNo), nowrap: true },
  { key: "customerName", label: "Customer", type: "text" },
  { key: "items", label: "Items", type: "text" },
  { key: "tanks", label: "Tangke", type: "int" },
  { key: "sales", label: "Sales", type: "money" },
  { key: "collected", label: "Nakolekta", type: "money" },
  { key: "method", label: "Paraan", type: "text", get: (r) => (r.collected ? r.method || "CASH" : "—") },
  { key: "unsettledRemittance", label: "Kulang (utang)", type: "money" },
  { key: "totalRemittance", label: "Total Remittance", type: "money" },
];
const detailFoot = (r, cols) => [{ label: "TOTAL", values: flat(r.totals, cols) }];
const cellClass = (c, r) => (c.key === "shortage" && (r.totals?.shortage ?? r.shortage) > 0 ? "text-danger" : c.key === "failed" && r.failed > 0 ? "text-warning-emphasis"
  : c.key === "totalRemittance" ? "fw-semibold text-primary" : null);
const years = computed(() => Array.from({ length: 6 }, (_, i) => thisYear - i));
</script>

<template>
  <div>
    <div class="card border-0 shadow-sm rounded-4 mb-3">
      <div class="card-body py-2 d-flex flex-wrap align-items-center gap-2">
        <div class="btn-group btn-group-sm" role="group" aria-label="Period">
          <button v-for="p in [['daily', 'Daily'], ['mtd', 'MTD'], ['ytd', 'YTD']]" :key="p[0]" class="btn"
            :class="period === p[0] ? 'btn-primary' : 'btn-outline-primary'" @click="period = p[0]; load()">{{ p[1] }}</button>
        </div>
        <input v-if="period === 'daily'" v-model="sel.day" type="date" :max="today" class="form-control form-control-sm" style="width: 150px;" aria-label="Petsa" />
        <select v-if="period === 'mtd'" v-model.number="sel.month" class="form-select form-select-sm" style="width: auto;" aria-label="Buwan">
          <option v-for="(m, i) in MONTHS" :key="m" :value="i + 1">{{ m }}</option>
        </select>
        <select v-if="period !== 'daily'" v-model.number="sel.year" class="form-select form-select-sm" style="width: auto;" aria-label="Taon">
          <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
        </select>
        <select v-model="sel.rider" class="form-select form-select-sm" style="width: auto; max-width: 200px;" aria-label="Driver">
          <option value="">Lahat ng driver</option>
          <option v-for="u in data?.riderOptions || []" :key="u._id" :value="u._id">{{ u.name }}{{ u.active ? "" : " (inactive)" }}</option>
        </select>
        <button class="btn btn-primary btn-sm" :disabled="loading" @click="load">
          <span v-if="loading" class="spinner-border spinner-border-sm me-1"></span><i v-else class="bi bi-arrow-repeat me-1"></i>Load
        </button>
        <div class="btn-group btn-group-sm ms-md-auto" role="group" aria-label="View">
          <button class="btn" :class="view === 'summary' ? 'btn-success' : 'btn-outline-success'" @click="view = 'summary'">Buod</button>
          <button class="btn" :class="view === 'detail' ? 'btn-success' : 'btn-outline-success'" @click="view = 'detail'">Detalye</button>
        </div>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

    <template v-if="data">
      <div class="row g-3 mb-4">
        <div class="col-6 col-md-3"><StatCard label="Deliveries" icon="bi-truck" :value="int(data.total.deliveries)" color="text-primary" :sub="data.total.failed ? `${data.total.failed} failed` : ''" /></div>
        <div class="col-6 col-md-3"><StatCard label="Tangke na na-deliver" icon="bi-fire" :value="int(data.total.tanks)" color="text-info" /></div>
        <div class="col-6 col-md-3"><StatCard label="Sales (delivery)" icon="bi-cash-coin" :value="peso(data.total.sales)" color="text-success" /></div>
        <div class="col-6 col-md-3"><StatCard label="Total Remittance" icon="bi-safe" :value="peso(data.total.totalRemittance)" color="text-dark" :sub="`COD ${peso(data.total.collected)} · ${peso(data.total.remitted)} naiabot`" /></div>
      </div>

      <ReportTable v-if="view === 'summary'" :title="`Per Driver — ${label}`" icon="bi-person-badge" :columns="sumCols" :rows="riders" :foot="sumFoot"
        :cell-class="cellClass" :loading="loading" :filename="`lpg-drivers-${range.from}_${range.to}`" :subtitle="`${range.from} hanggang ${range.to}`"
        empty="Walang na-deliver sa napiling panahon." />

      <template v-else>
        <div v-if="!riders.length" class="card border-0 shadow-sm rounded-4 text-center text-muted py-5 small">Walang na-deliver sa napiling panahon.</div>
        <ReportTable v-for="r in riders" :key="r.rider || 'none'" class="mb-3" :title="r.riderName" icon="bi-person-circle"
          :badge="`${int(r.totals.deliveries)} delivery`"
          :columns="period === 'daily' ? delCols : dayCols" :rows="period === 'daily' ? r.deliveries || [] : r.days"
          :foot="detailFoot(r, period === 'daily' ? delCols : dayCols)" :cell-class="cellClass"
          :filename="`lpg-driver-${r.riderName}-${range.from}_${range.to}`" :subtitle="`${r.riderName} · ${range.from} hanggang ${range.to}`"
          empty="Walang na-deliver (remittance lang)." />
      </template>
      <p class="small text-muted mt-3 mb-0">Binibilang ang delivery sa araw na na-deliver ito. Ang "Remitted" ay cash na naiabot ng rider sa araw na iyon; "Kulang" kapag mas mababa ang naiabot kaysa inaasahan.
        <strong>Total Remittance</strong> = {{ parts.length ? parts.join(" + ") : "(walang naka-ON)" }} — baguhin sa <router-link to="/summary-calculations">Summary Calculations</router-link>.</p>
    </template>
  </div>
</template>
