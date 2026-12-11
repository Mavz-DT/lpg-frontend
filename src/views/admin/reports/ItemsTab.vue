<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../../../services/api.js";
import { scopeParams } from "../../../composables/useReportScope.js";
import ReportTable from "./ReportTable.vue";
import { thisMonth, thisYear, MONTHS, monthRange, yearRange, monthLabel, weekday, dayLabel, r2, sumRows, avgRow } from "./shared.js";

// Item Summary (araw × item, isang buwan) at YTD Items (buwan × item, isang taon) — gaya ng WRS
const props = defineProps({ group: { type: String, default: "day" } }); // day | month
const isDay = props.group === "day";

const sel = reactive({ month: Number(thisMonth.slice(5, 7)), year: thisYear });
const measure = ref("qty");      // qty | revenue
const channel = ref("all");      // all | walkin | delivery (Item Summary lang)
const view = ref("total");       // total | avg (YTD Items lang)
const data = ref(null);
const loading = ref(false);
const error = ref("");

const ym = computed(() => `${sel.year}-${String(sel.month).padStart(2, "0")}`);
const range = computed(() => (isDay ? monthRange(ym.value) : yearRange(sel.year)));

async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = (await api.get("/reports/items", { params: { ...range.value, group: props.group, channel: isDay ? channel.value : "all", ...scopeParams() } })).data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);
const setChannel = (c) => { channel.value = c; load(); };

const items = computed(() => data.value?.items || []);
const isAcc = (it) => it.kind === "ACCESSORY";
const avgMode = computed(() => !isDay && view.value === "avg");
const cellOf = (r, it) => r.cells?.[it.product]?.[measure.value] || 0;
const per = (r, v) => (avgMode.value ? (r.openDays ? r2(v / r.openDays) : 0) : v);
const numType = computed(() => (measure.value === "revenue" ? "money" : avgMode.value ? "kg" : "int"));

const columns = computed(() => [
  ...(isDay
    ? [{ key: "key", label: "Petsa", type: "text", get: (r) => dayLabel(r.key), nowrap: true }, { key: "wd", label: "Araw", type: "text", get: (r) => weekday(r.key) }]
    : [{ key: "key", label: "Buwan", type: "text", get: (r) => MONTHS[Number(r.key.slice(5, 7)) - 1], nowrap: true }, { key: "openDays", label: "Open Days", type: "int" }]),
  ...items.value.map((it) => ({ key: it.product, label: `${it.brand} ${it.size}`, type: numType.value, acc: isAcc(it), get: (r) => per(r, cellOf(r, it)) })),
  // Qty: tangke lang ang binibilang (iba ang "piraso" ng accessories); Sales: lahat
  measure.value === "qty"
    ? { key: "_sum", label: "Tangke", type: numType.value, get: (r) => per(r, items.value.filter((i) => !isAcc(i)).reduce((s, i) => s + cellOf(r, i), 0)) }
    : { key: "_sum", label: "Total", type: "money", get: (r) => per(r, r2(items.value.reduce((s, i) => s + cellOf(r, i), 0))) },
]);
const rows = computed(() => data.value?.rows || []);
const foot = computed(() => {
  if (!data.value || !items.value.length) return [];
  const t = data.value.total;
  if (isDay) {
    const sum = sumRows(rows.value, columns.value);
    return [
      { label: "TOTAL", cls: "table-primary", values: sum },
      { label: `DAILY AVG (${t.openDays} araw)`, cls: "table-success", values: avgRow(sum, columns.value, t.openDays) },
    ];
  }
  // YTD Items: GRAND TOTAL o average kada bukas na araw ng buong taon
  const grand = { openDays: t.openDays, cells: t.cells };
  const values = {};
  for (const c of columns.value) {
    if (c.type === "text") continue;
    const raw = c.key === "openDays" ? t.openDays
      : c.key === "_sum" ? (measure.value === "qty" ? items.value.filter((i) => !isAcc(i)).reduce((s, i) => s + cellOf(grand, i), 0) : items.value.reduce((s, i) => s + cellOf(grand, i), 0))
      : cellOf(grand, items.value.find((i) => i.product === c.key));
    values[c.key] = c.key === "openDays" ? raw : per(grand, r2(raw));
  }
  return [{ label: avgMode.value ? "GRAND AVG / ARAW" : "GRAND TOTAL", cls: "table-primary", values }];
});
const cellClass = (c) => (c.key === "_sum" ? "fw-semibold" : c.acc ? "acc-col" : null);
const title = computed(() => (isDay ? `Item Summary — ${monthLabel(ym.value)}` : `YTD Items — ${sel.year}`));
const badge = computed(() => [measure.value === "qty" ? "Qty" : "Sales", isDay ? { all: "Lahat", walkin: "Walk-in", delivery: "Delivery" }[channel.value] : avgMode.value ? "Daily Avg" : "Total"].join(" · "));
const years = computed(() => Array.from({ length: 6 }, (_, i) => thisYear - i));
</script>

<template>
  <div>
    <div class="card border-0 shadow-sm rounded-4 mb-3">
      <div class="card-body py-2 d-flex flex-wrap align-items-center gap-2">
        <select v-if="isDay" v-model.number="sel.month" class="form-select form-select-sm" style="width: auto;" aria-label="Buwan">
          <option v-for="(m, i) in MONTHS" :key="m" :value="i + 1">{{ m }}</option>
        </select>
        <select v-model.number="sel.year" class="form-select form-select-sm" style="width: auto;" aria-label="Taon">
          <option v-for="y in years" :key="y" :value="y">{{ y }}</option>
        </select>
        <button class="btn btn-primary btn-sm" :disabled="loading" @click="load">
          <span v-if="loading" class="spinner-border spinner-border-sm me-1"></span><i v-else class="bi bi-arrow-repeat me-1"></i>Load
        </button>
        <div class="d-flex flex-wrap gap-2 ms-md-auto">
          <div class="btn-group btn-group-sm" role="group" aria-label="Sukat">
            <button class="btn" :class="measure === 'qty' ? 'btn-primary' : 'btn-outline-primary'" @click="measure = 'qty'">Qty</button>
            <button class="btn" :class="measure === 'revenue' ? 'btn-primary' : 'btn-outline-primary'" @click="measure = 'revenue'">Sales</button>
          </div>
          <div v-if="isDay" class="btn-group btn-group-sm" role="group" aria-label="Channel">
            <button v-for="c in [['all', 'Lahat'], ['walkin', 'Walk-in'], ['delivery', 'Delivery']]" :key="c[0]" class="btn"
              :class="channel === c[0] ? 'btn-success' : 'btn-outline-success'" :disabled="loading" @click="setChannel(c[0])">{{ c[1] }}</button>
          </div>
          <div v-else class="btn-group btn-group-sm" role="group" aria-label="Uri ng halaga">
            <button class="btn" :class="view === 'total' ? 'btn-success' : 'btn-outline-success'" @click="view = 'total'">Total</button>
            <button class="btn" :class="view === 'avg' ? 'btn-success' : 'btn-outline-success'" @click="view = 'avg'">Daily Avg</button>
          </div>
        </div>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

    <ReportTable v-if="data || loading" :title="title" :icon="isDay ? 'bi-grid-3x3' : 'bi-grid-1x2'" :badge="badge"
      :columns="columns" :rows="items.length ? rows : []" :foot="foot" :loading="loading && !data" :cell-class="cellClass"
      :filename="`lpg-items-${props.group}-${range.from}_${range.to}-${measure}`" :subtitle="`${range.from} hanggang ${range.to} · ${badge}`"
      empty="Walang naibentang item sa napiling panahon." />
    <p class="small text-muted mt-3 mb-0">
      Kasama sa Qty ang Refill, Swap, New Set, Hiram at Hulugan (hindi ang balik). Ang "Tangke" ay kabuuang tangke lang; ang accessories ay bilang ng piraso.
      <template v-if="isDay"> Ang Walk-in / Delivery ay ayon sa order sa POS.</template>
    </p>
  </div>
</template>

<style scoped>
:deep(td.acc-col) { background-color: rgba(var(--bs-warning-rgb), 0.06); }
</style>
