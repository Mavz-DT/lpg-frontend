<script setup>
// "Buksan ang drawer" — cash drawer na nakakabit sa printer. May maliit na menu para piliin ang paraan
// (RawBT o USB / System); naka-save kada device. Lumalabas lang kapag naka-on sa Settings (enableCashDrawer).
import { ref } from "vue";
import { useAuthStore } from "../stores/auth.js";
import { DRAWER_MODES, getDrawerMode, setDrawerMode, openCashDrawer } from "../utils/cashDrawer.js";

const props = defineProps({
  reason: { type: String, default: "" },   // lalabas sa slip (USB / System)
  label: { type: String, default: "Buksan ang drawer" },
  btnClass: { type: String, default: "btn-outline-dark" },
  size: { type: String, default: "sm" },
  align: { type: String, default: "start" }, // saan nakahanay ang menu: start | end
  up: { type: Boolean, default: false },      // pataas ang menu (hal. sa footer ng modal)
});
const auth = useAuthStore();
const mode = ref(getDrawerMode());
const menu = ref(false);
const done = ref(false);

function open() {
  menu.value = false;
  if (openCashDrawer({ reason: props.reason, user: auth.username })) {
    done.value = true;
    setTimeout(() => { done.value = false; }, 2500);
  }
}
function choose(m) { mode.value = m; setDrawerMode(m); menu.value = false; }
</script>

<template>
  <span v-if="auth.settings.enableCashDrawer" class="cash-drawer-btn position-relative d-inline-flex">
    <span class="btn-group" :class="`btn-group-${size}`">
      <button type="button" class="btn fw-semibold" :class="btnClass" :title="`Buksan ang cash drawer (${DRAWER_MODES[mode]})`" @click="open">
        <i class="bi me-1" :class="done ? 'bi-check2-circle' : 'bi-safe2'"></i>{{ done ? "Naipadala" : label }}
      </button>
      <button type="button" class="btn dropdown-toggle dropdown-toggle-split" :class="btnClass" aria-label="Paraan ng pagbukas ng drawer" :aria-expanded="menu" @click="menu = !menu"></button>
    </span>
    <div v-if="menu" class="dropdown-menu show shadow-sm small"
      :style="{ minWidth: '15rem', ...(up ? { bottom: '100%', top: 'auto' } : { top: '100%' }), ...(align === 'end' ? { right: 0, left: 'auto' } : { left: 0, right: 'auto' }) }">
      <h6 class="dropdown-header">Paraan (sa device na ito)</h6>
      <button v-for="(lbl, m) in DRAWER_MODES" :key="m" type="button" class="dropdown-item small" :class="{ active: mode === m }" @click="choose(m)">
        <i class="bi me-1" :class="m === 'rawbt' ? 'bi-bluetooth' : 'bi-printer'"></i>{{ lbl }}
      </button>
      <div class="px-3 pt-1 text-muted" style="font-size: 0.7rem; white-space: normal;">
        <b>Hindi bumukas?</b> Hindi alam ng app kung bumukas talaga ang drawer; naipadala lang ang utos. Tingnan:
        <ul class="ps-3 mb-0">
          <li>Nakasaksak ang kable ng drawer sa <b>printer</b> (hindi sa computer), at hindi naka-lock ang susi.</li>
          <li v-if="mode === 'rawbt'">Android lang. Naka-install ang RawBT, at nakakapag-print ng resibo mula rito.</li>
          <template v-else>
            <li>I-on ang "Open cash drawer" sa Printing preferences ng printer.</li>
            <li>Pindutin ang Print sa lalabas na window. Dapat may lumabas na maliit na slip.</li>
          </template>
        </ul>
      </div>
    </div>
  </span>
</template>
