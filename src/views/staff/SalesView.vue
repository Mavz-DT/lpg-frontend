<script setup>
import { ref, computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import ReceiptModal from "../../components/ReceiptModal.vue";
import AppModal from "../../components/AppModal.vue";
import SearchBox from "../../components/SearchBox.vue";
import { matches } from "../../utils/search.js";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";
import { LINE_LABEL, PAY_LABEL, saleNoLabel } from "../../utils/receipt.js";

// Listahan ng benta kada business day. STAFF: ngayong araw lang. ADMIN: kahit anong araw.
// Ang VOIDED ay hindi nawawala — nakalista kasama ang dahilan at kung sino.
const auth = useAuthStore();
const today = businessDay();
const day = ref(today);
const status = ref("");
const data = ref(null);
const loading = ref(true);
const error = ref("");
const flash = ref("");
const router = useRouter();
// I-edit = bubuksan ang POS na naka-prefill; pagka-save, papalitan ang benta (void + bago)
const editSale = (s) => router.push({ path: "/pos", query: { edit: s._id } });

const q = ref("");
const cashier = ref("");
const cashiers = computed(() => [...new Set((data.value?.sales || []).map((s) => s.createdByName).filter(Boolean))].sort());
const all = computed(() => data.value?.sales || []);
const sales = computed(() => all.value.filter((s) =>
  (!status.value || s.status === status.value) && (!cashier.value || s.createdByName === cashier.value) && matches(q.value, s.customerName)));
const filtering = computed(() => !!(q.value.trim() || cashier.value || status.value));
const shownTotal = computed(() => sales.value.filter((s) => s.status !== "VOIDED").reduce((t, s) => t + Math.round(s.chargesTotal * 100), 0) / 100);
const clearFilters = () => { q.value = ""; cashier.value = ""; status.value = ""; };
const time = (d) => new Date(d).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
const typeBadges = (s) => [...new Set(s.lines.map((l) => l.lineType))];

async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = (await api.get("/sales", { params: { day: day.value } })).data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}

const selected = ref(null);
const canVoid = (s) => s && s.status === "ACTIVE" && (auth.isAdmin || s.businessDay === today);

// ===== Void =====
const voidTarget = ref(null);
const voidReason = ref("");
const voidErr = ref("");
const voidBusy = ref(false);
function askVoid(s) {
  voidTarget.value = s;
  voidReason.value = "";
  voidErr.value = "";
}
async function doVoid() {
  voidErr.value = "";
  voidBusy.value = true;
  try {
    const { data: v } = await api.post(`/sales/${voidTarget.value._id}/void`, { reason: voidReason.value });
    flash.value = `Na-void ang benta ${saleNoLabel(v.saleNo)}.`;
    voidTarget.value = null;
    selected.value = null;
    await load();
  } catch (e) {
    voidErr.value = errMsg(e, "Hindi ma-void.");
  } finally {
    voidBusy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-receipt-cutoff me-2 text-primary"></i>Sales Record</h5>
        <small class="text-muted">Business day {{ data?.day || day }} (3:00 AM – 3:00 AM)</small>
      </div>
      <div class="d-flex gap-2 align-items-center">
        <input v-if="auth.isAdmin" v-model="day" type="date" :max="today" class="form-control form-control-sm" style="width: 150px;" @change="load" />
        <select v-model="status" class="form-select form-select-sm" style="width: 130px;">
          <option value="">Lahat</option>
          <option value="ACTIVE">Active</option>
          <option value="VOIDED">Voided</option>
        </select>
        <router-link to="/pos" class="btn btn-primary btn-sm text-nowrap"><i class="bi bi-cart-check me-1"></i>Daily Sales</router-link>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>

    <div v-if="data" class="row g-2 mb-3">
      <div class="col-6 col-lg-3">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Benta ({{ data.summary.count }})</small>
          <div class="fs-5 fw-bold">{{ formatPeso(data.summary.chargesTotal) }}</div>
          <small v-if="data.summary.voided" class="text-danger">{{ data.summary.voided }} voided</small>
        </div></div>
      </div>
      <div class="col-6 col-lg-3">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Natanggap na bayad</small>
          <div class="fs-5 fw-bold text-success">{{ formatPeso(data.summary.amountPaid) }}</div>
          <small v-if="data.summary.cashRefund" class="text-muted">Refund na cash: {{ formatPeso(data.summary.cashRefund) }}</small>
        </div></div>
      </div>
      <div class="col-6 col-lg-3">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Bagong utang</small>
          <div class="fs-5 fw-bold text-danger">{{ formatPeso(data.summary.balanceDue) }}</div>
        </div></div>
      </div>
      <div class="col-6 col-lg-3">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Dami (cylinders)</small>
          <div class="small">
            <span v-for="(q, k) in data.summary.qty" :key="k" v-show="q" class="me-2">{{ LINE_LABEL[k] }} <strong>{{ q }}</strong></span>
          </div>
        </div></div>
      </div>
    </div>

    <div class="card border-0 shadow-sm">
      <div class="card-body p-0">
        <div v-if="all.length" class="d-flex flex-wrap gap-2 align-items-center px-3 py-2 border-bottom">
          <SearchBox id="salesSearch" v-model="q" placeholder="Pangalan ng customer..." label="Hanapin ang customer" />
          <select v-model="cashier" class="form-select form-select-sm" style="width: auto; min-width: 160px;" aria-label="Recorded by">
            <option value="">Lahat ng nag-record</option>
            <option v-for="c in cashiers" :key="c" :value="c">{{ c }}</option>
          </select>
          <button v-if="filtering" class="btn btn-sm btn-outline-secondary" @click="clearFilters"><i class="bi bi-x-circle me-1"></i>Clear</button>
          <small class="ms-auto text-muted">
            <template v-if="filtering">{{ sales.length }} sa {{ all.length }} · <strong class="text-dark">{{ formatPeso(shownTotal) }}</strong></template>
            <template v-else>{{ all.length }} benta</template>
          </small>
        </div>
        <div v-if="loading" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
        <div v-else-if="!all.length" class="text-center text-muted py-5 small">Walang benta.</div>
        <div v-else-if="!sales.length" class="text-center text-muted py-5 small">Walang tugma sa search/filter. <button class="btn btn-link btn-sm p-0 align-baseline" @click="clearFilters">I-clear</button></div>
        <div v-else class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr><th>#</th><th>Oras</th><th>Customer</th><th>Uri</th><th class="text-end">Kabuuan</th><th>Bayad</th><th>Recorded by</th></tr>
            </thead>
            <tbody>
              <tr v-for="s in sales" :key="s._id" role="button" :class="{ 'opacity-50 text-decoration-line-through': s.status === 'VOIDED' }"
                @click="selected = s">
                <td class="text-nowrap">{{ saleNoLabel(s.saleNo) }}</td>
                <td class="text-nowrap">{{ time(s.saleDate) }}</td>
                <td>{{ s.customerName }}</td>
                <td><span v-for="t in typeBadges(s)" :key="t" class="badge text-bg-light border me-1">{{ LINE_LABEL[t] }}</span></td>
                <td class="text-end fw-semibold">{{ formatPeso(s.chargesTotal) }}</td>
                <td>
                  <span v-if="s.status === 'VOIDED' && s.replacedByNo" class="badge text-bg-secondary" :title="`Pinalitan ng ${saleNoLabel(s.replacedByNo)}`">NA-EDIT → {{ saleNoLabel(s.replacedByNo) }}</span>
                  <span v-else-if="s.status === 'VOIDED'" class="badge text-bg-danger">VOIDED</span>
                  <span v-else class="badge" :class="s.paymentStatus === 'PAID' ? 'text-bg-success' : 'text-bg-warning'">{{ PAY_LABEL[s.paymentStatus] }}</span>
                  <i v-if="s.delivery?.isDelivery" class="bi bi-truck text-primary ms-1" :title="`Delivery: ${s.delivery.status}`"></i>
                  <i v-if="s.stockCorrected" class="bi bi-exclamation-diamond text-info ms-1" title="Nabenta nang kulang ang stock sa system"></i>
                  <span v-if="s.replacesNo" class="badge text-bg-info ms-1" :title="`Kapalit ng ${saleNoLabel(s.replacesNo)}${s.editReason ? ': ' + s.editReason : ''}`"><i class="bi bi-pencil-square me-1"></i>Edit</span>
                  <span v-if="s.backdated" class="badge text-bg-warning ms-1" :title="s.encodedAt ? `In-encode noong ${new Date(s.encodedAt).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })}` : ''">Backdated</span>
                </td>
                <td>{{ s.createdByName }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <ReceiptModal v-if="selected && !voidTarget" :sale="selected" :can-void="canVoid(selected)" @close="selected = null" @void="askVoid" @edit="editSale" />

    <AppModal v-if="voidTarget" :title="`Void ${saleNoLabel(voidTarget.saleNo)}`" icon="bi-x-octagon" @close="voidTarget = null">
      <div v-if="voidErr" class="alert alert-danger py-2 small">{{ voidErr }}</div>
      <p class="small mb-2">
        Ibabalik ang inventory, deposit, at utang ng benta na ito. Hindi ito mabubura — mananatili sa records na <strong>VOIDED</strong>
        at makikita ng admin.
      </p>
      <label class="form-label small fw-semibold">Dahilan *</label>
      <input v-model="voidReason" type="text" maxlength="200" class="form-control form-control-sm" placeholder="hal. Maling item / maling customer" />
      <template #footer>
        <button class="btn btn-light btn-sm" @click="voidTarget = null">Cancel</button>
        <button class="btn btn-danger btn-sm fw-semibold" :disabled="voidBusy || voidReason.trim().length < 3" @click="doVoid">
          <span v-if="voidBusy" class="spinner-border spinner-border-sm me-1"></span>Void
        </button>
      </template>
    </AppModal>
  </div>
</template>
