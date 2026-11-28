<script setup>
import { computed, ref } from "vue";

// ============================================================================
// Simpleng column chart (isang series) — walang chart library (magaan).
// Mark specs (dataviz): column ≤ 24px, 4px rounded data-end, square sa baseline,
// recessive na grid, piling label lang (max at pinakahuli), hover tooltip,
// at table view para sa accessibility.
// ============================================================================
const props = defineProps({
  data: { type: Array, required: true },        // [{ label, value, title? }]
  format: { type: Function, default: (v) => String(v) },
  formatAxis: { type: Function, default: null },
  ariaLabel: { type: String, default: "Chart" },
});

const W = 600, H = 200, PAD_L = 44, PAD_R = 8, PAD_T = 18, PAD_B = 24;
const plotW = W - PAD_L - PAD_R, plotH = H - PAD_T - PAD_B;

// Malinis na ticks (hakbang na 1, 2, 2.5, 5 × 10^n). Kapag buong numero ang data
// (hal. bilang ng customer), buong numero rin ang ticks — walang umuulit na "1, 1, 2".
const niceStep = (raw) => {
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= raw);
};
const scale = computed(() => {
  const vals = props.data.map((d) => d.value || 0);
  const top = Math.max(0, ...vals);
  const intOnly = vals.every((v) => Number.isInteger(v));
  let step = top > 0 ? niceStep(top / 4) : 1;
  if (intOnly) step = Math.max(1, Math.ceil(step));
  const max = Math.max(step, Math.ceil(top / step) * step);
  const ticks = [];
  for (let t = 0; t <= max + step / 2; t += step) ticks.push(t);
  return { max, ticks };
});
const max = computed(() => scale.value.max);
const ticks = computed(() => scale.value.ticks);
const axisFmt = (v) => (props.formatAxis ? props.formatAxis(v) : v >= 10000 ? `${Math.round(v / 1000)}K` : Math.round(v).toLocaleString("en-PH"));

const band = computed(() => plotW / Math.max(1, props.data.length));
const barW = computed(() => Math.min(24, band.value * 0.6));
const bars = computed(() =>
  props.data.map((d, i) => {
    const h = max.value ? ((d.value || 0) / max.value) * plotH : 0;
    const x = PAD_L + i * band.value + (band.value - barW.value) / 2;
    const y = PAD_T + plotH - h;
    return { ...d, x, y, h, cx: x + barW.value / 2 };
  })
);
// Column na may 4px rounded na itaas, square sa baseline
const path = (b) => {
  const r = Math.min(4, b.h, barW.value / 2);
  const base = PAD_T + plotH;
  if (b.h <= 0) return "";
  return `M${b.x},${base} V${b.y + r} Q${b.x},${b.y} ${b.x + r},${b.y} H${b.x + barW.value - r} Q${b.x + barW.value},${b.y} ${b.x + barW.value},${b.y + r} V${base} Z`;
};
// Piling label: pinakamataas at pinakahuli
const labeled = computed(() => {
  const set = new Set();
  if (!bars.value.length) return set;
  let mi = 0;
  bars.value.forEach((b, i) => { if ((b.value || 0) > (bars.value[mi].value || 0)) mi = i; });
  if (bars.value[mi].value) set.add(mi);
  if (bars.value.at(-1).value) set.add(bars.value.length - 1);
  return set;
});

const hover = ref(-1);
const tip = computed(() => (hover.value >= 0 ? bars.value[hover.value] : null));
</script>

<template>
  <div class="position-relative">
    <svg :viewBox="`0 0 ${W} ${H}`" class="w-100" role="img" :aria-label="ariaLabel" @mouseleave="hover = -1">
      <g class="grid">
        <template v-for="t in ticks" :key="t">
          <line :x1="PAD_L" :x2="W - PAD_R" :y1="PAD_T + plotH - (t / max) * plotH" :y2="PAD_T + plotH - (t / max) * plotH" />
          <text :x="PAD_L - 6" :y="PAD_T + plotH - (t / max) * plotH + 3" text-anchor="end">{{ axisFmt(t) }}</text>
        </template>
      </g>
      <g v-for="(b, i) in bars" :key="b.label">
        <path :d="path(b)" class="bar" :class="{ dim: hover >= 0 && hover !== i }" />
        <text v-if="labeled.has(i)" :x="b.cx" :y="b.y - 5" text-anchor="middle" class="val">{{ format(b.value) }}</text>
        <text :x="b.cx" :y="H - 8" text-anchor="middle" class="xl">{{ b.label }}</text>
        <!-- mas malaking hit target kaysa sa bar -->
        <rect :x="PAD_L + i * band" :y="PAD_T" :width="band" :height="plotH" fill="transparent" @mouseenter="hover = i" @focus="hover = i" tabindex="0" />
      </g>
    </svg>
    <div v-if="tip" class="chart-tip shadow-sm" :style="{ left: `${(tip.cx / W) * 100}%` }">
      <div class="text-muted">{{ tip.title || tip.label }}</div>
      <div class="fw-semibold">{{ format(tip.value) }}</div>
    </div>
    <details class="small mt-1">
      <summary class="text-muted">Tingnan bilang table</summary>
      <table class="table table-sm small mb-0">
        <tbody>
          <tr v-for="d in data" :key="d.label"><td>{{ d.title || d.label }}</td><td class="text-end">{{ format(d.value) }}</td></tr>
        </tbody>
      </table>
    </details>
  </div>
</template>

<style scoped>
.bar { fill: var(--series-1, #2a78d6); transition: opacity 0.15s; }
.bar.dim { opacity: 0.45; }
.grid line { stroke: #e9ecef; stroke-width: 1; }
.grid text, .xl { fill: #6c757d; font-size: 10px; }
.val { fill: #212529; font-size: 10px; font-weight: 600; }
.chart-tip {
  position: absolute; top: 0; transform: translateX(-50%);
  background: #fff; border: 1px solid #dee2e6; border-radius: 8px;
  padding: 4px 8px; font-size: 0.75rem; pointer-events: none; white-space: nowrap;
}
rect:focus { outline: none; }
</style>
