<script setup>
import { ref, computed, nextTick } from "vue";
import { formatPeso } from "../composables/useMoney.js";

// Dropdown na may suggestions habang nagta-type (POS: tangke at accessories).
//  - Hinahanap sa brand, size, code at barcode; lahat ng salita dapat tumugma.
//  - ↑/↓ para pumili, Enter para piliin, Esc para isara.
//  - Eksaktong code/barcode + Enter (hal. scanner gun sa loob ng box) → diretsong pili.
// Dalawang gamit:
//  - "add" (walang `selected`): nililinis ang box pagkapili → tuloy-tuloy na pagdagdag (accessories).
//  - "select" (may `selected`): ipinapakita sa box ang napiling produkto (tangke ng isang line;
//    kasama rito ang auto-fill mula sa huling order ng customer).
const props = defineProps({
  items: { type: Array, default: () => [] },
  selected: { type: Object, default: undefined }, // undefined = add mode; null/obj = select mode
  placeholder: { type: String, default: "Hanapin…" },
  inputId: { type: String, default: undefined },
  max: { type: Number, default: 50 },
  priceOf: { type: Function, default: (p) => p.refillPrice },
  scan: { type: Boolean, default: false }, // ipakita ang Scan button
  invalid: { type: Boolean, default: false },
});
const emit = defineEmits(["pick", "scan"]);

const selectMode = computed(() => props.selected !== undefined);
const q = ref("");
const editing = ref(false);
const open = ref(false);
const active = ref(0);
const input = ref(null);
const list = ref(null);

const norm = (s) => String(s ?? "").toLowerCase();
const hay = (p) => norm(`${p.brand} ${p.size} ${p.code || ""} ${p.barcode || ""}`);
const label = (p) => (p ? `${p.brand} ${p.size}` : "");
const words = computed(() => norm(q.value).split(/\s+/).filter(Boolean));

const allMatches = computed(() => (words.value.length
  ? props.items.filter((p) => { const h = hay(p); return words.value.every((w) => h.includes(w)); })
  : props.items));
const matches = computed(() => allMatches.value.slice(0, props.max));
const total = computed(() => allMatches.value.length);

// Sa select mode: ang napili ang nakikita habang hindi nagta-type
const shown = computed(() => (selectMode.value && !editing.value ? label(props.selected) : q.value));

function show() {
  open.value = true;
  const i = selectMode.value && props.selected ? matches.value.findIndex((p) => p._id === props.selected._id) : -1;
  active.value = Math.max(0, i);
  scrollActive();
}
function onFocus() {
  if (selectMode.value) { editing.value = true; q.value = ""; }
  show();
}
function onInput(e) {
  editing.value = true;
  q.value = e.target.value;
  open.value = true;
  active.value = 0;
}

function scrollActive() {
  nextTick(() => list.value?.querySelector(".is-active")?.scrollIntoView({ block: "nearest" }));
}
function move(d) {
  if (!open.value) { show(); return; }
  const n = matches.value.length;
  if (!n) return;
  active.value = (active.value + d + n) % n;
  scrollActive();
}

function pick(p) {
  if (!p) return;
  emit("pick", p);
  q.value = "";
  active.value = 0;
  open.value = false;
  if (selectMode.value) { editing.value = false; input.value?.blur(); }
  else input.value?.focus(); // tuloy-tuloy ang pagdagdag
}

function onEnter() {
  const key = q.value.trim().toUpperCase();
  const exact = key && props.items.find((p) => (p.code && p.code.toUpperCase() === key) || (p.barcode && p.barcode.toUpperCase() === key));
  if (exact) return pick(exact);
  if (open.value && matches.value.length) pick(matches.value[active.value] || matches.value[0]);
}

// Hayaang matapos ang click sa suggestion bago isara
function onBlur() {
  setTimeout(() => { open.value = false; editing.value = false; if (selectMode.value) q.value = ""; }, 150);
}
function toggle() {
  if (open.value) { open.value = false; return; }
  input.value?.focus(); // → onFocus → bukas ang listahan
  if (document.activeElement === input.value && !open.value) show();
}

// Ipakita ang bahaging tumugma
function parts(text) {
  const s = String(text ?? "");
  if (!words.value.length) return [{ t: s, m: false }];
  const re = new RegExp(`(${words.value.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  // split na may capture group → [hindi-tugma, tugma, hindi-tugma, …]
  return s.split(re).map((t, i) => ({ t, m: i % 2 === 1 })).filter((x) => x.t);
}
</script>

<template>
  <div class="psearch position-relative">
    <div class="input-group">
      <span class="input-group-text bg-white"><i class="bi" :class="selectMode && selected && !editing ? 'bi-check2-circle text-success' : 'bi-search'"></i></span>
      <input
        :id="inputId"
        ref="input"
        :value="shown"
        type="search"
        class="form-control"
        :class="{ 'fw-semibold': selectMode && selected && !editing, 'is-invalid': invalid }"
        :placeholder="placeholder"
        autocomplete="off"
        role="combobox"
        aria-autocomplete="list"
        :aria-expanded="open"
        @focus="onFocus"
        @input="onInput"
        @blur="onBlur"
        @keydown.down.prevent="move(1)"
        @keydown.up.prevent="move(-1)"
        @keydown.enter.prevent="onEnter"
        @keydown.esc="open = false"
      />
      <button v-if="scan" class="btn btn-outline-primary" type="button" title="I-scan ang QR / barcode" aria-label="I-scan ang QR o barcode"
        @mousedown.prevent @click="open = false; emit('scan')">
        <i class="bi bi-qr-code-scan"></i>
      </button>
      <button class="btn btn-outline-secondary" type="button" tabindex="-1" :aria-label="open ? 'Isara ang listahan' : 'Ipakita ang listahan'"
        @mousedown.prevent @click="toggle">
        <i class="bi" :class="open ? 'bi-chevron-up' : 'bi-chevron-down'"></i>
      </button>
    </div>

    <div v-if="open" ref="list" class="psearch-menu shadow border rounded-3" role="listbox">
      <button
        v-for="(p, i) in matches"
        :key="p._id"
        type="button"
        role="option"
        :aria-selected="i === active"
        class="psearch-item"
        :class="{ 'is-active': i === active, 'is-current': selectMode && selected && selected._id === p._id }"
        @mousedown.prevent
        @mouseenter="active = i"
        @click="pick(p)"
      >
        <span class="min-w-0 text-start">
          <span class="d-block fw-semibold text-truncate">
            <i v-if="selectMode && selected && selected._id === p._id" class="bi bi-check2 text-success me-1"></i>
            <template v-for="(x, k) in parts(label(p))" :key="k"><mark v-if="x.m" class="p-0">{{ x.t }}</mark><template v-else>{{ x.t }}</template></template>
          </span>
          <span v-if="p.code || p.barcode" class="d-block small text-muted font-monospace text-truncate">{{ [p.code, p.barcode].filter(Boolean).join(" · ") }}</span>
        </span>
        <span class="fw-bold text-primary text-nowrap">{{ formatPeso(priceOf(p)) }}</span>
      </button>
      <div v-if="!matches.length" class="px-3 py-2 small text-muted">Walang tumugma sa “{{ q }}”.</div>
      <div v-else-if="total > matches.length" class="px-3 py-1 small text-muted border-top">
        {{ matches.length }} sa {{ total }} — mag-type pa para lumiit ang listahan.
      </div>
    </div>
  </div>
</template>

<style scoped>
.psearch-menu {
  position: absolute;
  z-index: 1050;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  max-height: 320px;
  overflow-y: auto;
  background: var(--bs-body-bg);
}
.psearch-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  width: 100%;
  padding: 0.5rem 0.75rem;
  border: 0;
  border-bottom: 1px solid var(--bs-border-color-translucent);
  background: transparent;
  min-height: 44px; /* madaling i-tap sa cellphone */
}
.psearch-item:last-child { border-bottom: 0; }
.psearch-item.is-current { background: rgba(var(--bs-success-rgb), 0.08); }
.psearch-item.is-active { background: rgba(var(--bs-primary-rgb), 0.1); }
.min-w-0 { min-width: 0; }
mark { background: #fff3cd; }
</style>
