<script setup>
import { computed, ref } from "vue";

// ============================================================================
// Cylinder inventory meter — Full / Empty / Nasa Customer kada brand × size.
// Kulay (validated, all-pairs): Full = series-1, Empty = series-2, Held = series-3.
// Ang aqua (series-3) ay < 3:1 contrast → laging may nakasulat na numero (relief rule).
// ============================================================================
const props = defineProps({
  rows: { type: Array, required: true },   // [{ brand, size, full, empty, held, total, lowStock }]
  totals: { type: Object, required: true }, // { full, empty, held, total }
});

const PARTS = [
  { key: "full", label: "Full", cls: "s1" },
  { key: "empty", label: "Empty", cls: "s2" },
  { key: "held", label: "Nasa Customer", cls: "s3" },
];
const pct = (v, t) => (t ? (v / t) * 100 : 0);

// Malaking tangke (kabuuan): stacked mula sa ibaba — Full, Empty, Held
const TANK = { x: 10, y: 14, w: 70, h: 120 };
const tankParts = computed(() => {
  const t = props.totals.total || 0;
  let y = TANK.y + TANK.h;
  return PARTS.map((p) => {
    const h = t ? (props.totals[p.key] / t) * TANK.h : 0;
    y -= h;
    return { ...p, y, h };
  });
});
const hover = ref(null);
</script>

<template>
  <div>
    <!-- Legend (laging may legend para sa ≥2 series) -->
    <div class="d-flex flex-wrap gap-3 small mb-2" role="list">
      <span v-for="p in PARTS" :key="p.key" class="d-inline-flex align-items-center gap-1" role="listitem">
        <span class="swatch" :class="p.cls"></span>{{ p.label }} <strong>{{ totals[p.key] }}</strong>
      </span>
      <span class="text-muted">Kabuuang pag-aari: <strong class="text-body">{{ totals.total }}</strong></span>
    </div>

    <div class="d-flex gap-3 align-items-start">
      <!-- Hugis-tangke na kabuuan -->
      <svg viewBox="0 0 90 150" width="76" class="flex-shrink-0" role="img"
        :aria-label="`Kabuuan: ${totals.full} full, ${totals.empty} empty, ${totals.held} nasa customer`">
        <defs><clipPath id="tankClip"><rect :x="TANK.x" :y="TANK.y" :width="TANK.w" :height="TANK.h" rx="16" /></clipPath></defs>
        <rect x="32" y="2" width="26" height="12" rx="3" class="valve" />
        <rect :x="TANK.x" :y="TANK.y" :width="TANK.w" :height="TANK.h" rx="16" class="tank-bg" />
        <g clip-path="url(#tankClip)">
          <rect v-for="p in tankParts" :key="p.key" :x="TANK.x" :y="p.y" :width="TANK.w" :height="Math.max(0, p.h - (p.h > 2 ? 2 : 0))" :class="p.cls" />
        </g>
        <rect :x="TANK.x" :y="TANK.y" :width="TANK.w" :height="TANK.h" rx="16" class="tank-outline" />
      </svg>

      <!-- Kada product: thin stacked bar na may 2px na puwang -->
      <div class="flex-grow-1 min-w-0">
        <div v-if="!rows.length" class="small text-muted">Wala pang product.</div>
        <div v-for="r in rows" :key="String(r.product)" class="mb-2 position-relative"
          @mouseenter="hover = r" @mouseleave="hover = null">
          <div class="d-flex justify-content-between small">
            <span class="fw-semibold text-truncate">{{ r.brand }} {{ r.size }}
              <span v-if="r.lowStock" class="badge text-bg-danger ms-1"><i class="bi bi-exclamation-triangle me-1"></i>Low stock</span>
            </span>
            <span class="text-muted text-nowrap ms-2">F {{ r.full }} · E {{ r.empty }} · C {{ r.held }}</span>
          </div>
          <div class="stack" role="img" :aria-label="`${r.brand} ${r.size}: ${r.full} full, ${r.empty} empty, ${r.held} nasa customer`">
            <template v-for="p in PARTS" :key="p.key">
              <div v-if="r[p.key] > 0" class="seg" :class="p.cls" :style="{ flexGrow: r[p.key] }"></div>
            </template>
            <div v-if="!r.total" class="seg empty-track" style="flex-grow: 1"></div>
          </div>
          <div v-if="hover === r && r.total" class="meter-tip shadow-sm small">
            <div v-for="p in PARTS" :key="p.key"><span class="swatch" :class="p.cls"></span> {{ p.label }}: <strong>{{ r[p.key] }}</strong> ({{ pct(r[p.key], r.total).toFixed(0) }}%)</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.min-w-0 { min-width: 0; }
.s1 { background: var(--series-1, #2a78d6); fill: var(--series-1, #2a78d6); }
.s2 { background: var(--series-2, #eb6834); fill: var(--series-2, #eb6834); }
.s3 { background: var(--series-3, #1baf7a); fill: var(--series-3, #1baf7a); }
.swatch { display: inline-block; width: 10px; height: 10px; border-radius: 3px; vertical-align: -1px; }
.stack { display: flex; gap: 2px; height: 8px; margin-top: 2px; }
.seg { border-radius: 4px; min-width: 4px; }
.empty-track { background: #e9ecef; }
.tank-bg { fill: #f1f3f5; }
.tank-outline { fill: none; stroke: #adb5bd; stroke-width: 1.5; }
.valve { fill: #adb5bd; }
.meter-tip {
  position: absolute; right: 0; top: 100%; z-index: 5; background: #fff;
  border: 1px solid #dee2e6; border-radius: 8px; padding: 4px 8px; white-space: nowrap;
}
</style>
