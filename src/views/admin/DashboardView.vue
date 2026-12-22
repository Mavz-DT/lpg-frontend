<script setup>
import { ref, computed, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import CylinderMeter from "../../components/charts/CylinderMeter.vue";
import ColumnChart from "../../components/charts/ColumnChart.vue";
import { formatPeso } from "../../composables/useMoney.js";
import { LINE_LABEL } from "../../utils/receipt.js";
import ScopeToggle from "../../components/ScopeToggle.vue";
import { useReportScope, scopeParams } from "../../composables/useReportScope.js";

// ADMIN: buong KPIs + graphs + tubo. STAFF: ngayong araw lang (walang revenue/cost).
const auth = useAuthStore();
const data = ref(null);
const trends = ref([]);
const error = ref("");

// Para sa axis: buong piso, IISANG istilo sa buong axis (compact kapag umabot ng 10K)
const revenueAxisMax = computed(() => Math.max(0, ...trends.value.map((t) => t.revenue)));
const pesoShort = (v) => {
  if (!v) return "₱0";
  if (revenueAxisMax.value >= 1e6) return `₱${(v / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (revenueAxisMax.value >= 1e4) return `₱${(v / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return `₱${Math.round(v).toLocaleString("en-PH")}`;
};
const kgFmt = (v) => `${Number(v || 0).toLocaleString("en-PH", { maximumFractionDigits: 1 })} kg`;
const monthLabel = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", timeZone: "UTC" });
const monthTitle = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString("en-PH", { month: "long", year: "numeric", timeZone: "UTC" });

// Pagbabago vs nakaraang buwan (parehong bilang ng araw)
const change = (cur, prev) => (prev ? Math.round(((cur - prev) / prev) * 100) : null);
const mtdChange = computed(() => (data.value?.mtd ? change(data.value.mtd.revenue, data.value.prevMtd.revenue) : null));

const series = (f) => trends.value.map((t) => ({ label: monthLabel(t.month), title: monthTitle(t.month), value: t[f] }));

// Unit economics (MTD, mga benta na may cost lang)
const ue = computed(() => {
  const m = data.value?.mtd;
  if (!m || !m.costedQty) return null;
  const price = m.avgPricePerTank, cost = m.avgCostPerTank;
  const margin = price - cost;
  return { price, cost, margin, marginPct: price ? Math.round((margin / price) * 100) : 0, costShare: price ? Math.min(100, (cost / price) * 100) : 0, qty: m.costedQty, profit: m.profit };
});

// Due ng utang (overdue / ngayon / sa loob ng 7 araw)
const udue = ref(null);
const dueAlert = computed(() => {
  const s = udue.value?.summary;
  return s && (s.overdueCount || s.todayCount || s.soonCount) ? s : null;
});

// Multi-branch: "Lahat ng branch" (ADMIN ng main) — pinagsamang KPIs, charts at stock + table kada branch
const scope = useReportScope();
const perBranch = ref(null);
const loading = ref(false);
async function load() {
  loading.value = true;
  error.value = "";
  try {
    const sp = scopeParams();
    data.value = (await api.get("/dashboard", { params: sp })).data;
    if (data.value.role === "ADMIN") {
      const [tr, ov] = await Promise.all([
        api.get("/dashboard/trends", { params: { months: 12, ...sp } }),
        scope.active.value ? api.get("/branches/overview", { params: { from: `${data.value.today.slice(0, 7)}-01`, to: data.value.today } }) : null,
      ]);
      trends.value = tr.data;
      perBranch.value = ov?.data || null;
    }
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
watch(() => scope.active.value, load);
// Cash Count ngayong araw (POS users): nabilang na ba ang kaha, at may kulang/sobra?
const cc = ref(null);
const ccAlert = computed(() => {
  const c = cc.value;
  if (!c) return null;
  if (c.status === "SHORT") return { cls: "alert-danger", icon: "bi-exclamation-triangle-fill", text: `Kulang ${formatPeso(-c.diff)}` };
  if (c.status === "OVER") return { cls: "alert-warning", icon: "bi-plus-circle-fill", text: `Sobra ${formatPeso(c.diff)}` };
  if (c.status === "MATCH") return { cls: "alert-success", icon: "bi-check-circle-fill", text: "Tugma" };
  return { cls: "alert-light border", icon: "bi-calculator", text: "Hindi pa nabibilang" };
});
onMounted(() => {
  if (auth.canSeeMenu({ key: "pos" })) api.get("/cash-count").then((r) => { cc.value = r.data; }).catch(() => {});
  api.get("/customers/utang-due", { params: { within: 7 } }).then((r) => { udue.value = r.data; }).catch(() => {});
  load();
});
</script>

<template>
  <div class="viz-root">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0">Dashboard</h5>
        <small class="text-muted">Business day {{ data?.today }} · Mabuhay, {{ auth.fullName || auth.username }}!</small>
      </div>
      <div class="d-flex flex-wrap align-items-center gap-2">
        <ScopeToggle v-if="auth.isAdmin" />
        <span v-if="loading && data" class="spinner-border spinner-border-sm text-muted"></span>
        <router-link v-if="auth.isAdmin" to="/reports" class="btn btn-outline-primary btn-sm"><i class="bi bi-graph-up me-1"></i>Reports</router-link>
      </div>
    </div>
    <div v-if="scope.active.value && data?.scope === 'all'" class="alert alert-primary py-2 small mb-3">
      <i class="bi bi-diagram-3 me-1"></i><b>Lahat ng branch ({{ scope.count.value }})</b> — pinagsamang benta, gastos, kaha, utang at stock. Ang mga link (hal. Follow-up, Deposits) ay papunta sa branch na nakabukas.
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="!data && !error" class="text-center text-muted py-5"><span class="spinner-border"></span></div>

    <router-link v-if="dueAlert && !scope.active.value" to="/follow-up?tab=utang" class="alert d-flex flex-wrap align-items-center gap-2 py-2 small text-decoration-none"
      :class="dueAlert.overdueCount ? 'alert-danger' : dueAlert.todayCount ? 'alert-warning' : 'alert-info'">
      <i class="bi bi-calendar2-week fs-5"></i>
      <b>Due ng utang:</b>
      <span v-if="dueAlert.overdueCount" class="badge text-bg-danger">{{ dueAlert.overdueCount }} overdue · {{ formatPeso(dueAlert.overdueAmount) }}</span>
      <span v-if="dueAlert.todayCount" class="badge text-bg-warning">{{ dueAlert.todayCount }} due ngayon · {{ formatPeso(dueAlert.todayAmount) }}</span>
      <span v-if="dueAlert.soonCount" class="badge text-bg-light border">{{ dueAlert.soonCount }} sa loob ng 7 araw · {{ formatPeso(dueAlert.soonAmount) }}</span>
      <span class="ms-auto">Tingnan <i class="bi bi-chevron-right"></i></span>
    </router-link>

    <router-link v-if="ccAlert && !scope.active.value" to="/cash-count" class="alert d-flex flex-wrap align-items-center gap-2 py-2 small text-decoration-none" :class="ccAlert.cls">
      <i :class="['bi', ccAlert.icon, 'fs-5']"></i>
      <b>Cash Count ngayon:</b> {{ ccAlert.text }}
      <span class="text-muted">· Dapat na laman {{ formatPeso(cc.expected) }}<template v-if="cc.counted !== null"> · Nabilang {{ formatPeso(cc.counted) }}</template></span>
      <span class="ms-auto">{{ cc.counted === null ? "Bilangin" : "Tingnan" }} <i class="bi bi-chevron-right"></i></span>
    </router-link>

    <!-- ===================== STAFF ===================== -->
    <template v-if="data && data.role === 'STAFF'">
      <div class="row g-2 mb-3">
        <div class="col-6 col-lg-3"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Benta ngayon</small>
          <div class="fs-3 fw-bold">{{ data.todayLite.salesCount }}</div>
          <small v-if="data.todayLite.voidCount" class="text-danger">{{ data.todayLite.voidCount }} voided</small>
        </div></div></div>
        <div class="col-6 col-lg-3"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Cash sa kaha (ngayon)</small>
          <div class="fs-3 fw-bold text-success">{{ formatPeso(data.todayLite.cashOnHand) }}</div>
          <small class="text-muted">Cash na pumasok − cash na lumabas</small>
        </div></div></div>
        <div class="col-12 col-lg-6"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Dami ngayon</small>
          <div class="d-flex flex-wrap gap-3 mt-1">
            <div v-for="(q, k) in data.todayLite.qty" :key="k"><div class="fs-5 fw-bold">{{ q }}</div><small class="text-muted">{{ LINE_LABEL[k] }}</small></div>
          </div>
        </div></div></div>
      </div>
      <div class="card border-0 shadow-sm"><div class="card-body">
        <h6 class="fw-bold mb-2">Cylinder Inventory</h6>
        <CylinderMeter :rows="data.meter.rows" :totals="data.meter.totals" />
      </div></div>
    </template>

    <!-- ===================== ADMIN ===================== -->
    <template v-if="data && data.role === 'ADMIN'">
      <div class="row g-2 mb-3">
        <div class="col-6 col-xl-2"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Benta ngayon</small>
          <div class="fs-5 fw-bold">{{ formatPeso(data.todaySummary.revenue) }}</div>
          <small class="text-muted">{{ data.todaySummary.salesCount }} benta</small>
        </div></div></div>
        <div class="col-6 col-xl-2"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Benta ngayong buwan</small>
          <div class="fs-5 fw-bold">{{ formatPeso(data.mtd.revenue) }}</div>
          <small v-if="mtdChange !== null" :class="mtdChange >= 0 ? 'text-success' : 'text-danger'">
            <i :class="mtdChange >= 0 ? 'bi bi-arrow-up' : 'bi bi-arrow-down'"></i> {{ Math.abs(mtdChange) }}% vs nakaraang buwan
          </small>
          <small v-else class="text-muted">Walang datos noong nakaraang buwan</small>
        </div></div></div>
        <div class="col-6 col-xl-2"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Kg ngayong buwan</small>
          <div class="fs-5 fw-bold">{{ kgFmt(data.mtd.kg) }}</div>
          <small class="text-muted">{{ data.mtd.activeCustomers }} active na customer</small>
        </div></div></div>
        <div class="col-6 col-xl-2"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Cash sa kaha ngayon</small>
          <div class="fs-5 fw-bold text-success">{{ formatPeso(data.todaySummary.cashOnHand) }}</div>
          <small class="text-muted">GCash/Bank: {{ formatPeso(data.todaySummary.nonCashOnHand ?? (data.todaySummary.salePaid.GCASH + data.todaySummary.salePaid.BANK + data.todaySummary.payments.GCASH + data.todaySummary.payments.BANK)) }}</small>
          <div v-if="data.todaySummary.supplierPaid && (data.todaySummary.supplierPaid.CASH || data.todaySummary.supplierPaid.GCASH || data.todaySummary.supplierPaid.BANK)" class="small text-warning-emphasis">
            <i class="bi bi-bag-check me-1"></i>Bawas: bayad sa supplier mula sa kaha {{ formatPeso(data.todaySummary.supplierPaid.CASH + data.todaySummary.supplierPaid.GCASH + data.todaySummary.supplierPaid.BANK) }}
          </div>
          <div v-if="data.todaySummary.expensePaid && (data.todaySummary.expensePaid.CASH + data.todaySummary.billPaid.CASH + (data.todaySummary.payrollPaid?.CASH || 0))" class="small text-warning-emphasis">
            <i class="bi bi-cash-stack me-1"></i>Bawas: expenses/maintenance/bills/sahod mula sa kaha {{ formatPeso(data.todaySummary.expensePaid.CASH + data.todaySummary.billPaid.CASH + (data.todaySummary.payrollPaid?.CASH || 0)) }}
          </div>
          <div v-if="data.todaySummary.ownerDraw" class="small text-warning-emphasis"><i class="bi bi-person-down me-1"></i>Bawas: kinuha ng may-ari {{ formatPeso(data.todaySummary.ownerDraw) }} (hindi gastos)</div>
        </div></div></div>
        <div class="col-6 col-xl-2"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Outstanding na utang</small>
          <div class="fs-5 fw-bold text-danger">{{ formatPeso(data.outstanding.debt) }}</div>
          <router-link to="/follow-up" class="small">{{ data.outstanding.debtors }} customer</router-link>
        </div></div></div>
        <div class="col-6 col-xl-2"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Deposit liability</small>
          <div class="fs-5 fw-bold">{{ formatPeso(data.outstanding.deposits) }}</div>
          <router-link to="/deposits" class="small">Tingnan</router-link>
        </div></div></div>
      </div>

      <!-- Tubo − Gastos = Net kita (ngayong buwan), gaya ng WRS -->
      <div class="row g-2 mb-3">
        <div class="col-12 col-md-4"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Tubo sa benta (ngayong buwan)*</small>
          <div class="fs-5 fw-bold text-primary">{{ formatPeso(data.mtd.profit) }}</div>
          <small class="text-muted">Benta − puhunan</small>
        </div></div></div>
        <div class="col-6 col-md-4"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Gastos (ngayong buwan)</small>
          <div class="fs-5 fw-bold text-danger">{{ formatPeso(data.mtd.totalExpenses) }}</div>
          <small class="text-muted"><router-link to="/expenses">Expenses</router-link> {{ formatPeso(data.mtd.expenses) }} · <router-link to="/maintenance">Maintenance</router-link> {{ formatPeso(data.mtd.maintenance || 0) }} · <router-link to="/employees">Sahod</router-link> {{ formatPeso(data.mtd.labor || 0) }} · <router-link to="/bills">Bills</router-link> {{ formatPeso(data.mtd.bills) }}</small>
        </div></div></div>
        <div class="col-6 col-md-4"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Net kita (ngayong buwan)*</small>
          <div class="fs-5 fw-bold" :class="data.mtd.netProfit >= 0 ? 'text-success' : 'text-danger'">{{ formatPeso(data.mtd.netProfit) }}</div>
          <small class="text-muted">Ngayong araw: <span :class="data.todaySummary.netProfit >= 0 ? 'text-success' : 'text-danger'">{{ formatPeso(data.todaySummary.netProfit) }}</span></small>
        </div></div></div>
      </div>

      <!-- Multi-branch: kada branch (ngayong buwan) -->
      <div v-if="scope.active.value && perBranch" class="card border-0 shadow-sm mb-3"><div class="card-body">
        <h6 class="fw-bold mb-2"><i class="bi bi-diagram-3 me-1"></i>Kada branch <small class="text-muted fw-normal">(ngayong buwan; utang at stock ay ngayon)</small></h6>
        <div class="table-responsive">
          <table class="table table-sm align-middle small mb-0">
            <thead class="table-light"><tr><th>Branch</th><th class="text-end">Benta ngayon</th><th class="text-end">Benta ngayong buwan</th><th class="text-end">Net kita</th><th class="text-end">Cash sa kaha</th><th class="text-end">Utang</th><th class="text-end">Full / Empty</th></tr></thead>
            <tbody>
              <tr v-for="r in perBranch.rows" :key="r.tenant.id">
                <td class="fw-semibold">{{ r.tenant.isMain ? "★ " : "" }}{{ r.tenant.businessName }} <span v-if="r.tenant.inTrial" class="badge text-bg-info">trial</span></td>
                <td class="text-end">{{ formatPeso(r.today.revenue) }}</td>
                <td class="text-end">{{ formatPeso(r.summary.revenue) }}</td>
                <td class="text-end" :class="{ 'text-danger': r.summary.netProfit < 0 }">{{ formatPeso(r.summary.netProfit) }}</td>
                <td class="text-end">{{ formatPeso(r.summary.cashOnHand) }}</td>
                <td class="text-end">{{ formatPeso(r.debt) }}</td>
                <td class="text-end">{{ r.stock.full }} / {{ r.stock.empty }}</td>
              </tr>
            </tbody>
            <tfoot class="fw-bold"><tr><td>Kabuuan</td><td class="text-end">{{ formatPeso(perBranch.totals.today.revenue) }}</td><td class="text-end">{{ formatPeso(perBranch.totals.summary.revenue) }}</td><td class="text-end">{{ formatPeso(perBranch.totals.summary.netProfit) }}</td><td class="text-end">{{ formatPeso(perBranch.totals.summary.cashOnHand) }}</td><td class="text-end">{{ formatPeso(perBranch.totals.debt) }}</td><td class="text-end">{{ perBranch.totals.stock.full }} / {{ perBranch.totals.stock.empty }}</td></tr></tfoot>
          </table>
        </div>
      </div></div>

      <div class="row g-3 mb-3">
        <div class="col-12 col-lg-7"><div class="card border-0 shadow-sm h-100"><div class="card-body">
          <h6 class="fw-bold mb-2">Cylinder Inventory</h6>
          <CylinderMeter :rows="data.meter.rows.filter((r) => r.kind !== 'ACCESSORY')" :totals="data.meter.totals" />
        </div></div></div>
        <div class="col-12 col-lg-5"><div class="card border-0 shadow-sm h-100"><div class="card-body">
          <h6 class="fw-bold mb-1">Ngayong buwan, kada uri</h6>
          <div class="row g-2 mb-3">
            <div v-for="(q, k) in data.mtd.qty" :key="k" class="col-4"><div class="fs-5 fw-bold">{{ q }}</div><small class="text-muted">{{ LINE_LABEL[k] }}</small></div>
          </div>
          <h6 class="fw-bold mb-1">Kita kada tangke <small class="text-muted fw-normal">(ngayong buwan)</small></h6>
          <div v-if="!ue" class="small text-muted">Wala pang benta na may puhunan. Ilagay ang <router-link to="/pricing">puhunan</router-link> sa Price Update.</div>
          <template v-else>
            <div class="d-flex justify-content-between small"><span>Average na presyo</span><strong>{{ formatPeso(ue.price) }}</strong></div>
            <div class="ue-bar my-1" role="img" :aria-label="`Puhunan ${ue.costShare.toFixed(0)}%, tubo ${ue.marginPct}%`">
              <div class="seg s2" :style="{ flexGrow: ue.cost }"></div>
              <div v-if="ue.margin > 0" class="seg s1" :style="{ flexGrow: ue.margin }"></div>
            </div>
            <div class="d-flex flex-wrap gap-3 small">
              <span><span class="swatch s2"></span> Puhunan {{ formatPeso(ue.cost) }}</span>
              <span><span class="swatch s1"></span> Tubo {{ formatPeso(ue.margin) }} ({{ ue.marginPct }}%)</span>
            </div>
            <div class="small text-muted mt-1">Kabuuang tubo: <strong class="text-body">{{ formatPeso(ue.profit) }}</strong> mula sa {{ ue.qty }} tangke na may puhunan<span v-if="data.mtd.accessories"> (kasama ang tubo sa accessories)</span></div>
          </template>
        </div></div></div>
      </div>

      <div class="row g-3">
        <div class="col-12 col-xl-4"><div class="card border-0 shadow-sm h-100"><div class="card-body">
          <h6 class="fw-bold mb-0">Benta kada buwan</h6>
          <small class="text-muted">12 buwan · walang deposit</small>
          <ColumnChart :data="series('revenue')" :format="formatPeso" :format-axis="pesoShort" aria-label="Benta kada buwan" />
        </div></div></div>
        <div class="col-12 col-xl-4"><div class="card border-0 shadow-sm h-100"><div class="card-body">
          <h6 class="fw-bold mb-0">Kg na naibenta</h6>
          <small class="text-muted">12 buwan</small>
          <ColumnChart :data="series('kg')" :format="kgFmt" aria-label="Kg na naibenta kada buwan" />
        </div></div></div>
        <div class="col-12 col-xl-4"><div class="card border-0 shadow-sm h-100"><div class="card-body">
          <h6 class="fw-bold mb-0">Active na customer</h6>
          <small class="text-muted">May benta sa buwan</small>
          <ColumnChart :data="series('activeCustomers')" :format="(v) => String(v)" aria-label="Active na customer kada buwan" />
        </div></div></div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.viz-root {
  --series-1: #2a78d6;
  --series-2: #eb6834;
  --series-3: #1baf7a;
}
.ue-bar { display: flex; gap: 2px; height: 10px; }
.ue-bar .seg { border-radius: 4px; }
.s1 { background: var(--series-1); }
.s2 { background: var(--series-2); }
.swatch { display: inline-block; width: 10px; height: 10px; border-radius: 3px; vertical-align: -1px; }
</style>
