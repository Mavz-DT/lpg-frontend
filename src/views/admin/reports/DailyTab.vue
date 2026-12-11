<script setup>
import { ref, computed, watch, onMounted } from "vue";
import api, { errMsg } from "../../../services/api.js";
import { scopeParams } from "../../../composables/useReportScope.js";
import StatCard from "./StatCard.vue";
import ReportTable from "./ReportTable.vue";
import { today, addDays, peso, kg, int, r2, sumRows, dayLabel, weekday } from "./shared.js";

// Daily Summary (gaya ng WRS): buod ng isang araw
const day = ref(today);
const data = ref(null);
const loading = ref(false);
const error = ref("");

async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = (await api.get("/reports/daily", { params: { day: day.value, ...scopeParams() } })).data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
watch(day, load);
onMounted(load);

const s = computed(() => data.value?.summary);
const M = ["CASH", "GCASH", "BANK"];
// Lahat ng natanggap kada paraan: benta + bayad sa utang + hulog + COD na nakolekta
const received = (m) => r2((s.value?.salePaid?.[m] || 0) + (s.value?.payments?.[m] || 0) + (s.value?.installmentPaid?.[m] || 0) + (s.value?.codCollected?.[m] || 0));
const settled = computed(() => r2(M.reduce((t, m) => t + (s.value?.payments?.[m] || 0), 0)));

const QTY = [
  ["REFILL", "Refill", "bi-arrow-repeat"], ["SWAP", "Swap", "bi-arrow-left-right"], ["NEW_SET", "New Set", "bi-bag-plus"],
  ["BORROW", "Hiram", "bi-box-arrow-up-right"], ["RETURN", "Balik", "bi-box-arrow-in-down-left"], ["INSTALLMENT", "Hulugan", "bi-calendar2-week"],
  ["ACCESSORY", "Accessories (pcs)", "bi-tools"],
];

const expCols = [
  { key: "name", label: "Uri ng gastos", type: "text" },
  { key: "amount", label: "Halaga", type: "money" },
];
const expRows = computed(() => (s.value ? [
  { name: "Sahod (Labor)", amount: s.value.labor },
  { name: "Operations (Daily Expenses)", amount: s.value.expenses },
  { name: "Maintenance", amount: s.value.maintenance },
  { name: "Bills (Daily)", amount: s.value.bills },
] : []));
const expFoot = computed(() => (s.value ? [{ label: "TOTAL", values: { amount: s.value.totalExpenses } }] : []));

const itemCols = [
  { key: "label", label: "Item", type: "text", get: (r) => `${r.brand} ${r.size}`, nowrap: true },
  { key: "refill", label: "Refill", type: "int", get: (r) => r.byType?.REFILL },
  { key: "swap", label: "Swap", type: "int", get: (r) => r.byType?.SWAP },
  { key: "newset", label: "New Set", type: "int", get: (r) => r.byType?.NEW_SET },
  { key: "borrow", label: "Hiram", type: "int", get: (r) => r.byType?.BORROW },
  { key: "inst", label: "Hulugan", type: "int", get: (r) => r.byType?.INSTALLMENT },
  { key: "pcs", label: "Pcs", type: "int", get: (r) => r.byType?.ACCESSORY },
  { key: "kg", label: "Kg", type: "kg" },
  { key: "revenue", label: "Benta", type: "money" },
];
const items = computed(() => data.value?.products || []);
const itemFoot = computed(() => (items.value.length ? [{ label: "TOTAL", values: sumRows(items.value, itemCols) }] : []));
const ch = computed(() => data.value?.channels);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <div class="input-group input-group-sm" style="width: auto;">
        <button class="btn btn-outline-secondary" aria-label="Nakaraang araw" @click="day = addDays(day, -1)"><i class="bi bi-chevron-left"></i></button>
        <input v-model="day" type="date" :max="today" class="form-control" style="width: 150px;" aria-label="Petsa" />
        <button class="btn btn-outline-secondary" aria-label="Susunod na araw" :disabled="day >= today" @click="day = addDays(day, 1)"><i class="bi bi-chevron-right"></i></button>
      </div>
      <button class="btn btn-primary btn-sm" :disabled="loading" @click="load">
        <span v-if="loading" class="spinner-border spinner-border-sm me-1"></span><i v-else class="bi bi-arrow-clockwise me-1"></i>Refresh
      </button>
      <span class="small text-muted ms-1">{{ weekday(day) }}, {{ dayLabel(day) }}<span v-if="day === today"> · Ngayon</span></span>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="!data && loading" class="text-center text-muted py-5"><span class="spinner-border"></span></div>

    <template v-if="s">
      <div class="row g-3 mb-4">
        <div class="col-6 col-md-3"><StatCard label="Total Sales" icon="bi-cash-coin" :value="peso(s.revenue)" color="text-primary" /></div>
        <div class="col-6 col-md-3"><StatCard label="Total Expenses" icon="bi-wallet2" :value="peso(s.totalExpenses)" color="text-danger" /></div>
        <div class="col-6 col-md-3"><StatCard label="Net Profit*" icon="bi-graph-up-arrow" :value="peso(s.netProfit)" :color="s.netProfit < 0 ? 'text-danger' : 'text-success'" /></div>
        <div class="col-6 col-md-3"><StatCard label="Transactions" icon="bi-receipt" :value="int(s.salesCount)" color="text-info" :sub="s.voidCount ? `${s.voidCount} voided` : ''" /></div>
      </div>

      <div class="section-label">Bayad at Kaha</div>
      <div class="row g-3 mb-4">
        <div class="col-6 col-md-4 col-xl"><StatCard label="Cash" icon="bi-cash" :value="peso(received('CASH'))" color="text-success" /></div>
        <div class="col-6 col-md-4 col-xl"><StatCard label="GCash" icon="bi-phone" :value="peso(received('GCASH'))" color="text-primary" /></div>
        <div class="col-6 col-md-4 col-xl"><StatCard label="Bank" icon="bi-bank" :value="peso(received('BANK'))" color="text-primary" /></div>
        <div class="col-6 col-md-4 col-xl"><StatCard label="Unsettled (bagong utang)" icon="bi-hourglass-split" :value="peso(s.newCredit)" color="text-warning-emphasis" /></div>
        <div class="col-6 col-md-4 col-xl"><StatCard label="Current Unsettled" icon="bi-people" :value="peso(data.outstanding.debt)" color="text-danger" :sub="`${data.outstanding.debtors} customer`" /></div>
        <div class="col-6 col-md-4 col-xl"><StatCard label="Balance Settled" icon="bi-check2-circle" :value="peso(settled)" color="text-success" sub="bayad sa utang" /></div>
        <div class="col-12 col-md-4 col-xl"><StatCard label="Cash on Hand" icon="bi-safe" :value="peso(s.cashOnHand)" :color="s.cashOnHand < 0 ? 'text-danger' : 'text-dark'" :sub="s.ownerDeducted ? `kasama ang −${peso(s.ownerDeducted)} na galing Owner` : 'kaha ngayong araw'" /></div>
      </div>

      <div class="section-label">Walk-in vs Delivery</div>
      <div class="row g-3 mb-4">
        <div v-for="c in [['walkin', 'Walk-in', 'bi-shop', 'text-primary'], ['delivery', 'Delivery', 'bi-truck', 'text-success']]" :key="c[0]" class="col-12 col-md-6">
          <div class="card border-0 shadow-sm rounded-4 p-3 h-100">
            <div class="d-flex align-items-center gap-2 mb-2">
              <i :class="['bi', c[2], 'fs-4', c[3]]"></i>
              <span class="fw-semibold">{{ c[1] }}</span>
              <span class="ms-auto fw-bold fs-5" :class="c[3]">{{ peso(ch[c[0]].revenue) }}</span>
            </div>
            <div class="d-flex flex-wrap gap-3 small text-muted">
              <span><b class="text-dark">{{ int(ch[c[0]].count) }}</b> order</span>
              <span><b class="text-dark">{{ int(ch[c[0]].tanks) }}</b> tangke</span>
              <span><b class="text-dark">{{ kg(ch[c[0]].kg) }}</b></span>
              <span v-if="ch[c[0]].accessories"><b class="text-dark">{{ int(ch[c[0]].accessories) }}</b> accessories</span>
              <span v-if="c[0] === 'delivery' && ch.delivery.deliveryFee">Delivery fee: <b class="text-dark">{{ peso(ch.delivery.deliveryFee) }}</b></span>
            </div>
          </div>
        </div>
      </div>

      <div class="section-label">Tangke at Items na Lumabas</div>
      <div class="d-flex flex-wrap gap-2 mb-4">
        <div v-for="q in QTY" :key="q[0]" class="qty-chip" :class="{ 'opacity-50': !s.qty[q[0]] }">
          <i :class="['bi', q[2], 'text-primary']"></i>
          <span class="text-muted">{{ q[1] }}</span>
          <b>{{ int(s.qty[q[0]]) }}</b>
        </div>
        <div class="qty-chip"><i class="bi bi-speedometer2 text-primary"></i><span class="text-muted">Kg</span><b>{{ kg(s.kg) }}</b></div>
      </div>

      <div class="row g-3">
        <div class="col-12 col-lg-5">
          <ReportTable title="Expense Breakdown" icon="bi-wallet2" :columns="expCols" :rows="expRows" :foot="expFoot"
            :filename="`lpg-expenses-${day}`" :subtitle="day" :exports="false" />
        </div>
        <div class="col-12 col-lg-7">
          <ReportTable title="Sales by Item" icon="bi-box-seam" :columns="itemCols" :rows="items" :foot="itemFoot"
            :filename="`lpg-items-${day}`" :subtitle="day" empty="Walang benta sa araw na ito." />
        </div>
      </div>
      <p class="small text-muted mt-3 mb-0">* Net Profit = (Benta − Puhunan) − Expenses − Maintenance − Sahod − Bills (hinati kada bukas na araw). Mula lang ang puhunan sa mga benta na may nakatalang cost.</p>
    </template>
  </div>
</template>

<style scoped>
.qty-chip { display: inline-flex; align-items: center; gap: 0.4rem; background: var(--bs-body-bg); border-radius: 999px; padding: 0.35rem 0.8rem; box-shadow: 0 0.125rem 0.25rem rgba(0, 0, 0, 0.075); font-size: 0.85rem; }
</style>
