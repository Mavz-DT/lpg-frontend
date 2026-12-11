<script setup>
import { ref, computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { formatPeso } from "../../composables/useMoney.js";
import { useAuthStore } from "../../stores/auth.js";
import EditDepositModal from "../../components/EditDepositModal.vue";

// Deposit liability ng dealer: perang hawak na kailangang ibalik kapag isinauli ang cylinder
const router = useRouter();
const summary = ref(null);
const loans = ref(null);
const product = ref("");
const page = ref(1);
const error = ref("");

const fmtDay = (d) => new Date(d).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Manila" });

// ADMIN: pumili ng tangke at i-edit ang deposit
const auth = useAuthStore();
const picked = ref(new Set());
const editing = ref(null);
const notice = ref("");
const pickedRows = computed(() => (loans.value?.rows || []).filter((l) => picked.value.has(l._id)));
const allPicked = computed(() => !!loans.value?.rows.length && loans.value.rows.every((l) => picked.value.has(l._id)));
function toggle(id) { const s = new Set(picked.value); s.has(id) ? s.delete(id) : s.add(id); picked.value = s; }
function toggleAll() { picked.value = allPicked.value ? new Set() : new Set(loans.value.rows.map((l) => l._id)); }
function pickZero() { picked.value = new Set(loans.value.rows.filter((l) => !l.depositPaid).map((l) => l._id)); }
async function onSaved(r) {
  editing.value = null;
  picked.value = new Set();
  notice.value = `Na-update ang deposit ng ${r.updated} tangke${r.unchanged ? ` (${r.unchanged} pareho na)` : ""}.`;
  try { summary.value = (await api.get("/deposits/summary")).data; } catch { /* ok */ }
  loadLoans();
}

async function loadLoans() {
  try {
    loans.value = (await api.get("/deposits/loans", { params: { product: product.value || undefined, page: page.value } })).data;
  } catch (e) { error.value = errMsg(e); }
}
onMounted(async () => {
  try { summary.value = (await api.get("/deposits/summary")).data; } catch (e) { error.value = errMsg(e); }
  loadLoans();
});
</script>

<template>
  <div>
    <div class="mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-safe me-2 text-primary"></i>Deposits &amp; Hiniram na Cylinders</h5>
      <small class="text-muted">Deposit na hawak ng negosyo — ire-refund kapag isinauli (POS → Return)</small>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="notice" class="alert alert-success py-2 small d-flex"><span class="me-auto">{{ notice }}</span><button class="btn-close btn-sm" @click="notice = ''"></button></div>

    <div v-if="summary" class="row g-2 mb-3">
      <div class="col-12 col-lg-4">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Kabuuang deposit liability</small>
          <div class="fs-4 fw-bold text-info-emphasis">{{ formatPeso(summary.total.deposit) }}</div>
          <small class="text-muted">{{ summary.total.qty }} cylinder · {{ summary.total.customers }} customer</small>
        </div></div>
      </div>
      <div class="col-6 col-lg-4">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Kada product</small>
          <div v-if="!summary.byProduct.length" class="small text-muted">Wala</div>
          <div v-for="p in summary.byProduct" :key="String(p.product)" class="d-flex justify-content-between small">
            <span>{{ p.brand }} {{ p.size }} ×{{ p.qty }}</span><span>{{ formatPeso(p.deposit) }}</span>
          </div>
        </div></div>
      </div>
      <div class="col-6 col-lg-4">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Gaano na katagal hawak</small>
          <div v-if="!summary.aging.length" class="small text-muted">Wala</div>
          <div v-for="a in summary.aging" :key="a.bucket" class="d-flex justify-content-between small">
            <span>{{ a.bucket }}</span><span>{{ a.qty }} · {{ formatPeso(a.deposit) }}</span>
          </div>
        </div></div>
      </div>
    </div>

    <div class="card border-0 shadow-sm">
      <div class="card-body p-0">
        <div class="d-flex gap-2 p-2 border-bottom">
          <select v-model="product" class="form-select form-select-sm" style="width: auto;" @change="page = 1; picked = new Set(); loadLoans()">
            <option value="">Lahat ng product</option>
            <option v-for="p in summary?.byProduct || []" :key="String(p.product)" :value="p.product">{{ p.brand }} {{ p.size }}</option>
          </select>
          <template v-if="auth.isAdmin && loans?.rows.length">
            <button class="btn btn-outline-secondary btn-sm" @click="pickZero"><i class="bi bi-check2-square me-1"></i>Piliin ang walang deposit (₱0)</button>
            <button class="btn btn-primary btn-sm" :disabled="!pickedRows.length" @click="editing = pickedRows">
              <i class="bi bi-pencil-square me-1"></i>I-edit ang deposit<span v-if="pickedRows.length"> ({{ pickedRows.length }})</span>
            </button>
          </template>
        </div>
        <div v-if="!loans" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
        <div v-else-if="!loans.rows.length" class="text-center text-muted py-5 small">Walang hiniram na cylinder.</div>
        <div v-else class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light"><tr><th v-if="auth.isAdmin" style="width: 2rem;"><input type="checkbox" class="form-check-input" :checked="allPicked" aria-label="Piliin lahat" @change="toggleAll" /></th><th>Customer</th><th>Cylinder</th><th>Mula</th><th class="text-end">Araw</th><th class="text-end">Deposit</th><th v-if="auth.isAdmin"></th></tr></thead>
            <tbody>
              <tr v-for="l in loans.rows" :key="l._id" role="button" :class="{ 'table-primary': picked.has(l._id) }" @click="router.push(`/customers/${l.customer}`)">
                <td v-if="auth.isAdmin" @click.stop><input type="checkbox" class="form-check-input" :checked="picked.has(l._id)" :aria-label="`Piliin ${l.customerName}`" @change="toggle(l._id)" /></td>
                <td><div class="fw-semibold">{{ l.customerName }}</div><div class="text-muted" style="font-size: 0.7rem;">{{ l.customerContact }}</div></td>
                <td>{{ l.brand }} {{ l.size }} <span v-if="l.source === 'OPENING'" class="badge text-bg-light border">Opening</span></td>
                <td class="text-nowrap">{{ fmtDay(l.borrowedAt) }}</td>
                <td class="text-end" :class="{ 'text-danger fw-semibold': l.days > 180 }">{{ l.days }}</td>
                <td class="text-end" :class="{ 'text-danger': !l.depositPaid }">{{ formatPeso(l.depositPaid) }}</td>
                <td v-if="auth.isAdmin" class="text-end" @click.stop>
                  <button class="btn btn-link btn-sm p-0" title="I-edit ang deposit" aria-label="I-edit ang deposit" @click="editing = [l]"><i class="bi bi-pencil"></i></button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="loans && loans.pages > 1" class="d-flex justify-content-between align-items-center px-3 py-2 border-top small">
          <span class="text-muted">{{ loans.total }} · page {{ loans.page }}/{{ loans.pages }}</span>
          <div class="btn-group btn-group-sm">
            <button class="btn btn-outline-secondary" :disabled="loans.page <= 1" @click="page--; picked = new Set(); loadLoans()">‹</button>
            <button class="btn btn-outline-secondary" :disabled="loans.page >= loans.pages" @click="page++; picked = new Set(); loadLoans()">›</button>
          </div>
        </div>
      </div>
    </div>
    <EditDepositModal v-if="editing" :loans="editing" @close="editing = null" @saved="onSaved" />
  </div>
</template>
