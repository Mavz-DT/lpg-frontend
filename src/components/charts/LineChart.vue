<script setup>
import { computed, ref } from "vue";

// ============================================================================
// Line chart (ilang series) — walang chart library. Dataviz specs:
// 2px na linya, recessive na grid, legend + direct label sa dulo (≤ 4 series),
// crosshair + tooltip sa hover, at table view para sa accessibility.
// Kulay: validated trio ng app (series-1/2/3) — fixed order, hindi cycled.
// ============================================================================
const props = defineProps({
  labels: { type: Array, required: true },              // x labels (maikli)
  titles: { type: Array, default: null },               // buong label sa tooltip/table
  series: { type: Array, required: true },              // [{ name, values: [] }]
  format: { type: Function, default: (v) => String(v) },
  ariaLabel: { type: String, default: "Line chart" },
});
const COLORS = ["var(--series-1, #2a78d6)", "var(--series-2, #eb6834)", "var(--series-3, #1baf7a)", "var(--series-4, #8a5cd1)"];

const W = 640, H = 240, PAD_L = 48, PAD_R = 72, PAD_T = 14, PAD_B = 26;
const plotW = W - PAD_L - PAD_R, plotH = H - PAD_T - PAD_B;

const niceStep = (raw) => {
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= raw);
};
const scale = computed(() => {
  const all = props.series.flatMap((s) => s.values.map((v) => v || 0));
  const hi = Math.max(0, ...all), lo = Math.min(0, ...all);
  const step = hi - lo > 0 ? niceStep((hi - lo) / 4) : 1;
  const max = Math.max(step, Math.ceil(hi / step) * step);
  const min = Math.floor(lo / step) * step;
  const ticks = [];
  for (let t = min; t <= max + step / 2; t += step) ticks.push(Math.round(t * 100) / 100);
  return { min, max, ticks };
});
const n = computed(() => props.labels.length);
const x = (i) => PAD_L + (n.value <= 1 ? plotW / 2 : (i / (n.value - 1)) * plotW);
const y = (v) => PAD_T + plotH - (((v || 0) - scale.value.min) / (scale.value.max - scale.value.min || 1)) * plotH;
const axisFmt = (v) => (Math.abs(v) >= 1000 ? `${Math.round(v / 100) / 10}K` : Math.round(v).toLocaleString("en-PH"));
const paths = computed(() => props.series.map((s) => s.values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")));
// x labels: hanggang ~10 lang para hindi magsiksikan
const every = computed(() => Math.max(1, Math.ceil(n.value / 10)));
// Direct labels sa dulo — iniiwasan ang pagpatong (min 12px ang pagitan)
const endLabels = computed(() => {
  const ls = props.series.map((s, k) => ({ k, name: s.name, y: y(s.values.at(-1)) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ls.length; i++) if (ls[i].y - ls[i - 1].y < 12) ls[i].y = ls[i - 1].y + 12;
  return ls;
});

const hover = ref(-1);
const svg = ref(null);
function onMove(e) {
  const r = svg.value.getBoundingClientRect();
  const px = ((e.clientX - r.left) / r.width) * W;
  const i = n.value <= 1 ? 0 : Math.round(((px - PAD_L) / plotW) * (n.value - 1));
  hover.value = Math.min(n.value - 1, Math.max(0, i));
}
const tipLeft = computed(() => `${(x(hover.value) / W) * 100}%`);
const tipAlign = computed(() => (x(hover.value) > W * 0.6 ? "translateX(-105%)" : "translateX(5%)"));
</script>

<template>
  <div class="position-relative">
    <div class="d-flex flex-wrap gap-3 small mb-1" aria-hidden="true">
      <span v-for="(s, k) in series" :key="s.name" class="d-inline-flex align-items-center gap-1">
        <span class="key" :style="{ background: COLORS[k] }"></span>{{ s.name }}
      </span>
    </div>
    <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" class="w-100" role="img" :aria-label="ariaLabel"
      @mousemove="onMove" @mouseleave="hover = -1" @touchstart.passive="onMove($event.touches[0])" @touchmove.passive="onMove($event.touches[0])">
      <g class="grid">
        <template v-for="t in scale.ticks" :key="t">
          <line :x1="PAD_L" :x2="W - PAD_R" :y1="y(t)" :y2="y(t)" :class="{ zero: t === 0 }" />
          <text :x="PAD_L - 6" :y="y(t) + 3" text-anchor="end">{{ axisFmt(t) }}</text>
        </template>
        <template v-for="(l, i) in labels" :key="i">
          <text v-if="i % every === 0 || i === labels.length - 1" :x="x(i)" :y="H - 8" text-anchor="middle">{{ l }}</text>
        </template>
      </g>
      <line v-if="hover >= 0" class="cross" :x1="x(hover)" :x2="x(hover)" :y1="PAD_T" :y2="PAD_T + plotH" />
      <path v-for="(d, k) in paths" :key="k" :d="d" fill="none" :stroke="COLORS[k]" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
      <template v-if="hover >= 0">
        <circle v-for="(s, k) in series" :key="k" :cx="x(hover)" :cy="y(s.values[hover])" r="4" :fill="COLORS[k]" stroke="#fff" stroke-width="2" />
      </template>
      <text v-for="l in endLabels" :key="l.k" :x="W - PAD_R + 6" :y="l.y + 3" class="end">{{ l.name }}</text>
    </svg>
    <div v-if="hover >= 0" class="chart-tip shadow-sm" :style="{ left: tipLeft, transform: tipAlign }">
      <div class="text-muted">{{ (titles || labels)[hover] }}</div>
      <div v-for="(s, k) in series" :key="s.name" class="d-flex align-items-center gap-2">
        <span class="key" :style="{ background: COLORS[k] }"></span><span class="text-muted">{{ s.name }}</span>
        <span class="fw-semibold ms-auto">{{ format(s.values[hover] || 0) }}</span>
      </div>
    </div>
    <details class="small mt-1">
      <summary class="text-muted">Tingnan bilang table</summary>
      <div class="table-responsive no-sticky">
        <table class="table table-sm small mb-0">
          <thead><tr><th></th><th v-for="s in series" :key="s.name" class="text-end">{{ s.name }}</th></tr></thead>
          <tbody>
            <tr v-for="(l, i) in labels" :key="i"><td>{{ (titles || labels)[i] }}</td><td v-for="s in series" :key="s.name" class="text-end">{{ format(s.values[i] || 0) }}</td></tr>
          </tbody>
        </table>
      </div>
    </details>
  </div>
</template>

<style scoped>
.key { display: inline-block; width: 12px; height: 3px; border-radius: 2px; }
.grid line { stroke: #e9ecef; stroke-width: 1; }
.grid line.zero { stroke: #adb5bd; }
.grid text { fill: #6c757d; font-size: 10px; }
.end { fill: #495057; font-size: 10px; font-weight: 600; }
.cross { stroke: #adb5bd; stroke-width: 1; stroke-dasharray: 3 3; }
.chart-tip {
  position: absolute; top: 24px; background: #fff; border: 1px solid #dee2e6; border-radius: 8px;
  padding: 6px 10px; font-size: 0.75rem; pointer-events: none; white-space: nowrap; min-width: 150px;
}
</style>
