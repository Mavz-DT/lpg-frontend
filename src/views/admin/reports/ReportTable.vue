<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from "vue";
import { useReportScope } from "../../../composables/useReportScope.js";
import { exportCsv, exportPdf, formatCell, cellValue } from "../../../utils/exportReport.js";

// ============================================================================
// Table card na gaya ng WRS: card-header (icon + title + badge + actions),
// table-sm table-hover, TOTAL (table-primary) at DAILY AVG (table-success).
// Kasama ang Fullscreen / PDF / CSV.
// foot: [{ label, cls, values: { [c.key]: value } }]
// ============================================================================
const props = defineProps({
  title: { type: String, required: true },
  icon: { type: String, default: "bi-table" },
  badge: { type: String, default: "" },
  columns: { type: Array, required: true },
  rows: { type: Array, default: () => [] },
  foot: { type: Array, default: () => [] },
  filename: { type: String, default: "lpg-report" },
  subtitle: { type: String, default: "" },
  loading: { type: Boolean, default: false },
  empty: { type: String, default: "Walang datos sa napiling petsa." },
  clickable: { type: Boolean, default: false },
  cellClass: { type: Function, default: null },
  exports: { type: Boolean, default: true },
  maxHeight: { type: String, default: "" },
});
const emit = defineEmits(["row-click"]);
const scope = useReportScope(); // pangalan sa PDF: branch, o "Lahat ng branch"

const isNum = (c) => ["money", "int", "kg", "pct"].includes(c.type);
const show = (c, v) => {
  if (c.type === "money" && (v || v === 0)) return `₱${formatCell(c, v)}`;
  return formatCell(c, v);
};
const footFlat = computed(() => props.foot.map((f) => ({ __flat: true, ...f.values, [props.columns[0].key]: f.label })));

const exporting = ref(false);
const err = ref("");
const doCsv = () => exportCsv(props.filename + scope.fileSuffix.value, props.columns, props.rows, footFlat.value);
async function doPdf() {
  exporting.value = true;
  err.value = "";
  try {
    await exportPdf({
      filename: props.filename + scope.fileSuffix.value, title: props.title, subtitle: props.subtitle, businessName: scope.label.value,
      columns: props.columns, rows: props.rows, totalRow: footFlat.value, landscape: props.columns.length > 7,
    });
  } catch (e) {
    err.value = `Hindi magawa ang PDF: ${e.message}`;
  } finally {
    exporting.value = false;
  }
}

// Fullscreen (gaya ng WRS)
const box = ref(null);
const full = ref(false);
const sync = () => { full.value = document.fullscreenElement === box.value; };
async function toggleFull() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await box.value?.requestFullscreen?.();
  } catch { /* hindi suportado */ }
}
onMounted(() => document.addEventListener("fullscreenchange", sync));
onBeforeUnmount(() => document.removeEventListener("fullscreenchange", sync));
</script>

<template>
  <div ref="box" class="card shadow-sm border-0 rounded-4 report-card" :class="{ 'is-full': full }">
    <div class="card-header bg-white py-2 px-3 fw-semibold text-primary d-flex flex-wrap align-items-center gap-2 rounded-top-4">
      <span class="me-auto"><i :class="['bi', icon, 'me-2']"></i>{{ title }}
        <span v-if="badge" class="badge bg-primary-subtle text-primary-emphasis fw-normal ms-1">{{ badge }}</span>
      </span>
      <slot name="actions"></slot>
      <div v-if="exports" class="d-flex gap-1">
        <button class="btn btn-outline-secondary btn-sm" :title="full ? 'Lumabas sa fullscreen' : 'Fullscreen'" :aria-label="full ? 'Lumabas sa fullscreen' : 'Fullscreen'" @click="toggleFull">
          <i :class="['bi', full ? 'bi-fullscreen-exit' : 'bi-arrows-fullscreen']"></i>
        </button>
        <button class="btn btn-outline-danger btn-sm" :disabled="!rows.length || exporting" @click="doPdf">
          <span v-if="exporting" class="spinner-border spinner-border-sm"></span><i v-else class="bi bi-filetype-pdf"></i><span class="d-none d-sm-inline ms-1">PDF</span>
        </button>
        <button class="btn btn-outline-success btn-sm" :disabled="!rows.length" @click="doCsv">
          <i class="bi bi-filetype-csv"></i><span class="d-none d-sm-inline ms-1">CSV</span>
        </button>
      </div>
    </div>
    <div class="card-body p-0">
      <slot name="top"></slot>
      <div v-if="err" class="alert alert-danger py-2 small m-2">{{ err }}</div>
      <div v-if="loading" class="text-center text-muted py-5"><span class="spinner-border spinner-border-sm me-2"></span>Kinukuha…</div>
      <div v-else-if="!rows.length" class="text-center text-muted py-5 small"><i class="bi bi-inbox d-block fs-3 mb-1"></i>{{ empty }}</div>
      <div v-else class="table-responsive" :style="maxHeight ? { maxHeight } : null">
        <table class="table table-hover table-sm mb-0 small align-middle">
          <thead class="table-light">
            <tr><th v-for="c in columns" :key="c.key" class="text-nowrap" :class="{ 'text-end': isNum(c) }">{{ c.label }}</th></tr>
          </thead>
          <tbody>
            <tr v-for="(r, i) in rows" :key="r._id || r.key || r.day || i" :role="clickable ? 'button' : null" @click="clickable && emit('row-click', r)">
              <td v-for="c in columns" :key="c.key"
                :class="[{ 'text-end text-nowrap': isNum(c), 'text-nowrap': c.nowrap, 'text-muted': isNum(c) && !cellValue(c, r) }, cellClass ? cellClass(c, r) : null]">
                <slot :name="`cell-${c.key}`" :row="r" :value="cellValue(c, r)">{{ isNum(c) && !cellValue(c, r) ? "–" : show(c, cellValue(c, r)) }}</slot>
              </td>
            </tr>
          </tbody>
          <tfoot v-if="foot.length" class="fw-bold">
            <tr v-for="f in foot" :key="f.label" :class="f.cls || 'table-primary'">
              <td v-for="(c, ci) in columns" :key="c.key" :class="{ 'text-end text-nowrap': isNum(c), 'text-nowrap': ci === 0 }">
                {{ ci === 0 ? f.label : (f.values[c.key] === undefined || f.values[c.key] === null ? "" : show(c, f.values[c.key])) }}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <slot name="bottom"></slot>
    </div>
  </div>
</template>

<style scoped>
.report-card.is-full { overflow: auto; border-radius: 0 !important; }
.report-card.is-full .table-responsive { max-height: calc(100vh - 60px) !important; }
</style>
