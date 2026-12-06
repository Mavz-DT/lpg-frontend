<script setup>
import { ref, computed, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "../../stores/auth.js";
import DailyTab from "./reports/DailyTab.vue";
import MtdTab from "./reports/MtdTab.vue";
import ItemsTab from "./reports/ItemsTab.vue";
import YtdTab from "./reports/YtdTab.vue";
import ChartsTab from "./reports/ChartsTab.vue";
import DriversTab from "./reports/DriversTab.vue";
import LedgerTab from "./reports/LedgerTab.vue";

// ============================================================================
// Reports & Analytics (ADMIN) — kapareho ng layout ng WRS Reports:
// Daily Summary · Month to Date · Item Summary · YTD Items · Year to Date · Charts · Drivers,
// kasama ang mga LPG-only: Cash · Utang Aging · Cashiers · Audit.
// Karamihan ay galing sa DailySummary (mabilis kahit malaki ang data).
// ============================================================================
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const TABS = computed(() => [
  { key: "daily", label: "Daily Summary", icon: "bi-calendar-day" },
  { key: "mtd", label: "Month to Date", icon: "bi-calendar3" },
  { key: "items", label: "Item Summary", icon: "bi-grid-3x3" },
  { key: "ytditems", label: "YTD Items", icon: "bi-grid-1x2" },
  { key: "ytd", label: "Year to Date", icon: "bi-calendar-range" },
  { key: "charts", label: "Charts", icon: "bi-graph-up" },
  ...(auth.user?.settings?.enableDelivery ? [{ key: "drivers", label: "Drivers", icon: "bi-truck" }] : []),
  { key: "cash", label: "Cash", icon: "bi-cash-stack", lpg: true },
  { key: "aging", label: "Utang Aging", icon: "bi-hourglass-split", lpg: true },
  { key: "cashiers", label: "Cashiers", icon: "bi-person-badge", lpg: true },
  { key: "exceptions", label: "Audit", icon: "bi-shield-exclamation", lpg: true },
]);
// Naaalala ang tab sa URL (?tab=) para gumana ang back/refresh
const tab = ref(TABS.value.some((t) => t.key === route.query.tab) ? route.query.tab : "daily");
watch(tab, (t) => router.replace({ query: { ...route.query, tab: t } }));
const isLedger = computed(() => ["cash", "aging", "cashiers", "exceptions"].includes(tab.value));
</script>

<template>
  <div class="reports-page">
    <h5 class="fw-bold text-primary mb-4"><i class="bi bi-bar-chart-line me-2"></i>Reports &amp; Analytics</h5>

    <ul class="nav nav-tabs mb-4 flex-nowrap overflow-auto report-tabs" role="tablist">
      <li v-for="t in TABS" :key="t.key" class="nav-item" :class="{ 'ms-lg-auto': t.key === 'cash' }">
        <button class="nav-link text-nowrap" :class="{ active: tab === t.key, 'lpg-tab': t.lpg }" role="tab" :aria-selected="tab === t.key" @click="tab = t.key">
          <i :class="['bi', t.icon, 'me-1']"></i>{{ t.label }}
        </button>
      </li>
    </ul>

    <KeepAlive>
      <DailyTab v-if="tab === 'daily'" />
      <MtdTab v-else-if="tab === 'mtd'" />
      <ItemsTab v-else-if="tab === 'items'" key="items" group="day" />
      <ItemsTab v-else-if="tab === 'ytditems'" key="ytditems" group="month" />
      <YtdTab v-else-if="tab === 'ytd'" />
      <ChartsTab v-else-if="tab === 'charts'" />
      <DriversTab v-else-if="tab === 'drivers'" />
    </KeepAlive>
    <LedgerTab v-if="isLedger" :key="tab" :kind="tab" />
  </div>
</template>

<style>
.reports-page .section-label { font-size: 0.75rem; font-weight: 600; color: var(--bs-secondary-color); text-transform: uppercase; letter-spacing: 0.06em; margin-bottom: 0.5rem; }
.reports-page .report-tabs { scrollbar-width: thin; }
.reports-page .report-tabs .nav-link { font-size: 0.875rem; }
.reports-page .report-tabs .nav-link.lpg-tab:not(.active) { color: var(--bs-secondary-color); }
</style>
