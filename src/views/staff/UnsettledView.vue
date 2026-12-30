<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import { useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import CashDrawerButton from "../../components/CashDrawerButton.vue";
import StatementModal from "../../components/StatementModal.vue";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";
import SearchBox from "../../components/SearchBox.vue";
import { matches } from "../../utils/search.js";
import {
  saleNoLabel, paymentNoLabel, METHOD_LABEL, getPrinterWidth, printPaymentRawBT, printPaymentSystem,
} from "../../utils/receipt.js";

// ============================================================================
// Unsettled & Settled Sales — gaya ng online WRS:
//   Total Unsettled → Unsettled Sales (kada benta) → Drivers Summary →
//   Partially Paid Today → Settled Today
// Ang balanse kada benta ay galing sa backend (FIFO: ang bayad ay sa pinakamatanda muna).
// ============================================================================

const auth = useAuthStore();
const router = useRouter();
const data = ref(null);
const loading = ref(false);
const error = ref("");
const success = ref("");
const day = ref(businessDay());
const today = businessDay();

async function load() {
  loading.value = true;
  error.value = "";
  try { data.value = (await api.get("/customers/unsettled", { params: { day: day.value } })).data; } catch (e) { error.value = errMsg(e); } finally { loading.value = false; }
}
watch(day, load);

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Manila" }) : "—");
const fmtTime = (d) => new Date(d).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });

// ----- Filter + sort (gaya ng WRS)
const customerSearch = ref("");
const driverFilter = ref("");
const sortBy = ref("date");
const sortDir = ref("asc");
function toggleSort(k) {
  if (sortBy.value === k) sortDir.value = sortDir.value === "asc" ? "desc" : "asc";
  else { sortBy.value = k; sortDir.value = "asc"; }
}
const driverOptions = computed(() => [...new Set((data.value?.rows || []).map((r) => r.deliveredBy || "__NONE__"))].sort());
const showDeliveredBy = computed(() => (data.value?.rows || []).some((r) => r.deliveredBy));
const filtered = computed(() => {
  return (data.value?.rows || []).filter((r) =>
    matches(customerSearch.value, r.customerName, r.contactNumber)
    && (!driverFilter.value || (driverFilter.value === "__NONE__" ? !r.deliveredBy : r.deliveredBy === driverFilter.value)));
});
const sorted = computed(() => {
  const dir = sortDir.value === "asc" ? 1 : -1;
  return [...filtered.value].sort((a, b) => {
    if (sortBy.value === "customer") return dir * a.customerName.localeCompare(b.customerName) || (new Date(a.date || 0) - new Date(b.date || 0));
    if (sortBy.value === "balance") return dir * (a.balance - b.balance);
    return dir * ((a.date ? new Date(a.date) : 0) - (b.date ? new Date(b.date) : 0));
  });
});
// Ang customer search ay sakop din ang Partially Paid at Settled
const partial = computed(() => (data.value?.payments.partial || []).filter((p) => matches(customerSearch.value, p.customerName)));
const settled = computed(() => (data.value?.payments.settled || []).filter((p) => matches(customerSearch.value, p.customerName)));
const filteredTotal = computed(() => Math.round(filtered.value.reduce((s, r) => s + r.balance * 100, 0)) / 100);
// Kabuuang utang ng isang customer (para sa "Bayaran")
const customerBalance = (cid) => Math.round((data.value?.rows || []).filter((r) => String(r.customer) === String(cid)).reduce((s, r) => s + r.balance * 100, 0)) / 100;

// ----- Bayad (gaya ng Customers → Tanggap ng Bayad)
const payOpen = ref(false);
const payErr = ref("");
const payBusy = ref(false);
const pay = reactive({ customer: null, name: "", balance: 0, clientId: "", method: "CASH", refNo: "", tendered: "", notes: "" });
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
function openPay(r) {
  Object.assign(pay, { customer: r.customer, name: r.customerName, balance: customerBalance(r.customer), clientId: newId(), method: "CASH", refNo: "", tendered: "", notes: "" });
  payErr.value = "";
  payOpen.value = true;
}
const cents = (v) => Math.round(Number(v || 0) * 100);
const payApplied = computed(() => Math.min(cents(pay.tendered), cents(pay.balance)) / 100);
const paySukli = computed(() => Math.max(0, cents(pay.tendered) - cents(pay.balance)) / 100);
const payReceipt = ref(null);
const billFor = ref(""); // customer na sisingilin (print)
const printWidth = ref(getPrinterWidth());
async function submitPay() {
  payErr.value = "";
  payBusy.value = true;
  try {
    const { data: p } = await api.post(`/customers/${pay.customer}/payments`, {
      clientId: pay.clientId, method: pay.method, refNo: pay.method === "CASH" ? "" : pay.refNo, notes: pay.notes, tendered: Number(pay.tendered),
    });
    payOpen.value = false;
    payReceipt.value = p;
    success.value = `Naitala ang bayad ni ${pay.name}. Natitirang utang: ${formatPeso(p.balanceAfter)}.`;
    setTimeout(() => { success.value = ""; }, 5000);
    await load();
  } catch (e) { payErr.value = errMsg(e, "Hindi ma-save ang bayad."); } finally { payBusy.value = false; }
}

onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <h5 class="fw-bold text-primary mb-0"><i class="bi bi-exclamation-circle me-2"></i>Unsettled &amp; Settled Sales</h5>
      <button class="btn btn-sm btn-outline-secondary" :disabled="loading" @click="load"><i class="bi bi-arrow-clockwise me-1"></i>Refresh</button>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="success" class="alert alert-success py-2 small">{{ success }}</div>

    <!-- Total Unsettled — All Dates -->
    <div class="card border-0 shadow-sm rounded-4 mb-4 border-start border-danger border-4">
      <div class="card-body py-3 px-4 d-flex align-items-center justify-content-between">
        <div>
          <div class="text-muted small"><i class="bi bi-exclamation-triangle me-1 text-danger"></i>Total Unsettled (All Dates)</div>
          <div class="fw-bold fs-4 text-danger">{{ formatPeso(data?.total || 0) }}</div>
          <div v-if="data" class="small text-muted">{{ data.customers }} customer · {{ data.rows.length }} order</div>
        </div>
        <i class="bi bi-wallet2 text-danger" style="font-size: 2.5rem; opacity: 0.2;"></i>
      </div>
    </div>

    <!-- Unsettled Sales -->
    <div class="card shadow-sm border-0 rounded-4 mb-4">
      <div class="card-header bg-danger text-white rounded-top-4 py-2 px-3 fw-semibold">
        <i class="bi bi-clock me-2"></i>Unsettled Sales
        <span class="badge bg-dark ms-2">{{ data?.rows.length || 0 }}</span>
      </div>
      <div v-if="loading && !data" class="text-center py-4"><span class="spinner-border text-warning"></span></div>
      <div v-else-if="!data?.rows.length" class="text-center text-muted py-4 small">Walang unsettled sales.</div>
      <div v-else class="card-body p-0">
        <div class="d-flex gap-2 flex-wrap p-3 pb-2 align-items-end border-bottom">
          <div style="min-width: 200px;">
            <label class="form-label small fw-semibold mb-1" for="uSearch"><i class="bi bi-search me-1"></i>Hanapin ang Customer</label>
            <SearchBox id="uSearch" v-model="customerSearch" placeholder="Pangalan o numero..." label="Hanapin ang customer" />
          </div>
          <div v-if="showDeliveredBy" style="min-width: 170px;">
            <label class="form-label small fw-semibold mb-1" for="uDriver"><i class="bi bi-truck me-1"></i>Driver</label>
            <select id="uDriver" v-model="driverFilter" class="form-select form-select-sm">
              <option value="">Lahat ng Driver</option>
              <option v-for="d in driverOptions" :key="d" :value="d">{{ d === "__NONE__" ? "— (Walang Delivered By)" : d }}</option>
            </select>
          </div>
          <button v-if="customerSearch || driverFilter" class="btn btn-sm btn-outline-secondary" @click="customerSearch = ''; driverFilter = ''">
            <i class="bi bi-x-circle me-1"></i>Clear
          </button>
          <div class="ms-auto align-self-center text-muted small">
            {{ filtered.length }} resulta · <strong class="text-danger">{{ formatPeso(filteredTotal) }}</strong>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table table-hover table-sm mb-0 small align-middle">
            <thead class="table-light">
              <tr>
                <th class="ps-3 user-select-none" role="button" @click="toggleSort('date')">
                  Date <i :class="sortBy === 'date' ? (sortDir === 'asc' ? 'bi bi-arrow-up' : 'bi bi-arrow-down') : 'bi bi-arrow-down-up text-muted opacity-50'"></i>
                </th>
                <th class="user-select-none" role="button" @click="toggleSort('customer')">
                  Customer <i :class="sortBy === 'customer' ? (sortDir === 'asc' ? 'bi bi-arrow-up' : 'bi bi-arrow-down') : 'bi bi-arrow-down-up text-muted opacity-50'"></i>
                </th>
                <th>Item</th>
                <th class="text-end">Total</th>
                <th class="text-end">Received</th>
                <th class="text-end user-select-none" role="button" @click="toggleSort('balance')">
                  Balance <i :class="sortBy === 'balance' ? (sortDir === 'asc' ? 'bi bi-arrow-up' : 'bi bi-arrow-down') : 'bi bi-arrow-down-up text-muted opacity-50'"></i>
                </th>
                <th v-if="showDeliveredBy" class="text-center">Delivered By</th>
                <th class="text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in sorted" :key="r.id">
                <td class="ps-3 text-nowrap">
                  {{ fmtDate(r.date) }}
                  <div v-if="r.daysOld !== null" class="text-muted" style="font-size: 0.7rem;">{{ r.daysOld }} araw na</div>
                </td>
                <td>
                  <router-link :to="`/customers/${r.customer}`" class="fw-semibold text-decoration-none">{{ r.customerName }}</router-link>
                  <div class="text-muted" style="font-size: 0.7rem;">{{ r.contactNumber }}</div>
                </td>
                <td>
                  <span v-if="r.saleNo" class="text-muted me-1">{{ saleNoLabel(r.saleNo) }}</span>{{ r.items }}
                </td>
                <td class="text-end">{{ formatPeso(r.total) }}</td>
                <td class="text-end text-success">{{ formatPeso(r.received) }}</td>
                <td class="text-end fw-bold text-danger">{{ formatPeso(r.balance) }}</td>
                <td v-if="showDeliveredBy" class="text-center">{{ r.deliveredBy || "—" }}</td>
                <td class="text-center text-nowrap">
                  <button class="btn btn-sm btn-success py-0" title="Tanggap ng Bayad" @click="openPay(r)"><i class="bi bi-cash-coin me-1"></i>Bayad</button>
                  <button class="btn btn-sm btn-outline-primary py-0 ms-1" title="I-print ang singil sa utang (lahat ng hindi pa bayad)" :aria-label="`I-print ang singil sa utang ni ${r.customerName}`" @click="billFor = String(r.customer)"><i class="bi bi-printer"></i></button>
                  <button class="btn btn-sm btn-outline-secondary py-0 ms-1" title="History ng customer" @click="router.push(`/customers/${r.customer}`)"><i class="bi bi-clock-history"></i></button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- Drivers Unsettled Sales Summary -->
    <div v-if="data?.drivers.some((d) => d.rider)" class="card shadow-sm border-0 rounded-4 mb-4">
      <div class="card-header bg-dark text-white rounded-top-4 py-2 px-3 fw-semibold">
        <i class="bi bi-truck-front me-2"></i>Drivers Unsettled Sales Summary
        <span class="badge bg-light text-dark ms-2">{{ data.drivers.filter((d) => d.rider).length }} driver(s)</span>
      </div>
      <div class="table-responsive">
        <table class="table table-sm small mb-0 align-middle">
          <thead class="table-light"><tr><th class="ps-3">Driver</th><th class="text-center">Customers</th><th class="text-center">Orders</th><th class="text-end pe-3">Unsettled</th></tr></thead>
          <tbody>
            <tr v-for="d in data.drivers" :key="d.rider" role="button" @click="driverFilter = d.rider || '__NONE__'">
              <td class="ps-3 fw-semibold">{{ d.rider || "— (Walang Delivered By)" }}</td>
              <td class="text-center">{{ d.customers }}</td>
              <td class="text-center">{{ d.orders }}</td>
              <td class="text-end pe-3 fw-bold text-danger">{{ formatPeso(d.balance) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Petsa para sa mga bayad -->
    <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
      <label class="small fw-semibold" for="uDay"><i class="bi bi-calendar3 me-1"></i>Mga bayad sa petsa:</label>
      <input id="uDay" v-model="day" type="date" :max="today" class="form-control form-control-sm" style="max-width: 170px;" />
      <span v-if="data" class="small text-muted">Kabuuang nakolekta: <strong class="text-success">{{ formatPeso(data.payments.total) }}</strong></span>
    </div>

    <!-- Partially Paid -->
    <div class="card shadow-sm border-0 rounded-4 mb-4">
      <div class="card-header bg-warning text-dark rounded-top-4 py-2 px-3 fw-semibold">
        <i class="bi bi-hourglass-split me-2"></i>Partially Paid {{ day === today ? "Today" : `(${day})` }}
        <span class="badge bg-dark text-warning ms-2">{{ customerSearch.trim() && data?.payments.partial.length ? `${partial.length}/` : "" }}{{ data?.payments.partial.length || 0 }}</span>
      </div>
      <div v-if="!partial.length" class="text-center text-muted py-3 small">{{ customerSearch.trim() && data?.payments.partial.length ? "Walang tugma sa search." : "Wala." }}</div>
      <div v-else class="table-responsive">
        <table class="table table-sm small mb-0 align-middle">
          <thead class="table-light"><tr><th class="ps-3">Customer</th><th>Oras</th><th class="text-center">Paraan</th><th class="text-end">Binayaran Ngayon</th><th class="text-end pe-3">Natitirang Balance</th></tr></thead>
          <tbody>
            <tr v-for="p in partial" :key="p._id">
              <td class="ps-3"><router-link :to="`/customers/${p.customer}`" class="fw-semibold text-decoration-none">{{ p.customerName }}</router-link> <span class="text-muted">{{ paymentNoLabel(p.paymentNo) }}</span></td>
              <td>{{ fmtTime(p.date) }}</td>
              <td class="text-center">{{ METHOD_LABEL[p.method] }}<span v-if="p.refNo" class="text-muted"> {{ p.refNo }}</span></td>
              <td class="text-end text-success fw-semibold">{{ formatPeso(p.amount) }}</td>
              <td class="text-end pe-3 text-danger fw-semibold">{{ formatPeso(p.balanceAfter) }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Settled -->
    <div class="card shadow-sm border-0 rounded-4 mb-4">
      <div class="card-header bg-success text-white rounded-top-4 py-2 px-3 fw-semibold">
        <i class="bi bi-check-circle me-2"></i>Settled {{ day === today ? "Today" : `(${day})` }}
        <span class="badge bg-light text-success ms-2">{{ customerSearch.trim() && data?.payments.settled.length ? `${settled.length}/` : "" }}{{ data?.payments.settled.length || 0 }}</span>
      </div>
      <div v-if="!settled.length" class="text-center text-muted py-3 small">{{ customerSearch.trim() && data?.payments.settled.length ? "Walang tugma sa search." : "Wala pang na-settle." }}</div>
      <div v-else class="table-responsive">
        <table class="table table-sm small mb-0 align-middle">
          <thead class="table-light"><tr><th class="ps-3">Customer</th><th>Oras</th><th class="text-center">Paraan</th><th class="text-end">Binayaran</th><th class="text-center pe-3">Status</th></tr></thead>
          <tbody>
            <tr v-for="p in settled" :key="p._id">
              <td class="ps-3"><router-link :to="`/customers/${p.customer}`" class="fw-semibold text-decoration-none">{{ p.customerName }}</router-link> <span class="text-muted">{{ paymentNoLabel(p.paymentNo) }}</span></td>
              <td>{{ fmtTime(p.date) }}</td>
              <td class="text-center">{{ METHOD_LABEL[p.method] }}<span v-if="p.refNo" class="text-muted"> {{ p.refNo }}</span></td>
              <td class="text-end text-success fw-semibold">{{ formatPeso(p.amount) }}</td>
              <td class="text-center pe-3"><span class="badge text-bg-success">Bayad na lahat</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Tanggap ng Bayad -->
    <AppModal v-if="payOpen" :title="`Bayad · ${pay.name}`" icon="bi-cash-coin" @close="payOpen = false">
      <div v-if="payErr" class="alert alert-danger py-2 small">{{ payErr }}</div>
      <div class="d-flex justify-content-between small mb-2"><span>Kabuuang utang</span><strong class="text-danger">{{ formatPeso(pay.balance) }}</strong></div>
      <div class="btn-group btn-group-sm w-100 mb-2" role="group" aria-label="Paraan ng bayad">
        <button v-for="m in ['CASH', 'GCASH', 'BANK']" :key="m" type="button" class="btn" :class="pay.method === m ? 'btn-primary' : 'btn-outline-primary'" @click="pay.method = m">{{ METHOD_LABEL[m] }}</button>
      </div>
      <div v-if="pay.method !== 'CASH'" class="mb-2">
        <label class="form-label small mb-0 text-muted" for="pRef">Ref no.</label>
        <input id="pRef" v-model="pay.refNo" type="text" maxlength="60" class="form-control form-control-sm" />
      </div>
      <label class="form-label small fw-semibold mb-0" for="pAmt">Inabot</label>
      <div class="input-group mb-2">
        <span class="input-group-text">₱</span>
        <input id="pAmt" v-model="pay.tendered" type="number" min="0" step="0.01" class="form-control" />
        <button class="btn btn-outline-secondary" type="button" @click="pay.tendered = pay.balance">Buo</button>
      </div>
      <div v-if="Number(pay.tendered) > 0" class="small">
        <div class="d-flex justify-content-between"><span>Ibabawas sa utang</span><strong>{{ formatPeso(payApplied) }}</strong></div>
        <div v-if="paySukli" class="d-flex justify-content-between"><span>Sukli</span><strong>{{ formatPeso(paySukli) }}</strong></div>
        <div class="text-muted mt-1">Sa pinakamatandang utang muna ibabawas.</div>
      </div>
      <input v-model="pay.notes" type="text" maxlength="200" class="form-control form-control-sm mt-2" placeholder="Note (optional)" aria-label="Note" />
      <template #footer>
        <button class="btn btn-light btn-sm" @click="payOpen = false">Cancel</button>
        <button class="btn btn-success btn-sm fw-semibold" :disabled="payBusy || !(Number(pay.tendered) > 0)" @click="submitPay">
          <span v-if="payBusy" class="spinner-border spinner-border-sm me-1"></span>I-save ang Bayad
        </button>
      </template>
    </AppModal>

    <!-- Resibo ng bayad -->
    <StatementModal v-if="billFor" :customer-id="billFor" @close="billFor = ''" />

    <AppModal v-if="payReceipt" :title="`Bayad ${paymentNoLabel(payReceipt.paymentNo)}`" icon="bi-receipt" @close="payReceipt = null">
      <div class="small" style="font-family: 'Courier New', monospace; max-width: 320px; margin: 0 auto;">
        <div class="d-flex justify-content-between"><span>Utang bago</span><span>{{ formatPeso(payReceipt.balanceBefore) }}</span></div>
        <div class="d-flex justify-content-between"><span>Inabot ({{ METHOD_LABEL[payReceipt.method] }})</span><span>{{ formatPeso(payReceipt.tendered) }}</span></div>
        <div class="d-flex justify-content-between fw-bold"><span>Ibinawas sa utang</span><span>{{ formatPeso(payReceipt.amount) }}</span></div>
        <div class="d-flex justify-content-between"><span>Sukli</span><span>{{ formatPeso(payReceipt.change) }}</span></div>
        <div class="d-flex justify-content-between fw-bold border-top mt-1 pt-1"><span>Natitirang utang</span><span>{{ formatPeso(payReceipt.balanceAfter) }}</span></div>
      </div>
      <template #footer>
        <CashDrawerButton class="me-auto" up :reason="`Bayad ${paymentNoLabel(payReceipt.paymentNo)}`" :btn-class="payReceipt.method === 'CASH' ? 'btn-dark' : 'btn-outline-dark'" />
        <button class="btn btn-outline-primary btn-sm" @click="printPaymentRawBT(payReceipt, auth.receiptInfo, printWidth)"><i class="bi bi-bluetooth me-1"></i>RawBT</button>
        <button class="btn btn-outline-primary btn-sm" @click="printPaymentSystem(payReceipt, auth.receiptInfo, printWidth)"><i class="bi bi-printer me-1"></i>USB / System</button>
        <button class="btn btn-primary btn-sm" @click="payReceipt = null">Done</button>
      </template>
    </AppModal>
  </div>
</template>
