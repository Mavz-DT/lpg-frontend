<script setup>
import { ref, onMounted } from "vue";
import { useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { formatPeso } from "../../composables/useMoney.js";

// Deposit liability ng dealer: perang hawak na kailangang ibalik kapag isinauli ang cylinder
const router = useRouter();
const summary = ref(null);
const loans = ref(null);
const product = ref("");
const page = ref(1);
const error = ref("");

const fmtDay = (d) => new Date(d).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Manila" });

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
          <select v-model="product" class="form-select form-select-sm" style="width: auto;" @change="page = 1; loadLoans()">
            <option value="">Lahat ng product</option>
            <option v-for="p in summary?.byProduct || []" :key="String(p.product)" :value="p.product">{{ p.brand }} {{ p.size }}</option>
          </select>
        </div>
        <div v-if="!loans" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
        <div v-else-if="!loans.rows.length" class="text-center text-muted py-5 small">Walang hiniram na cylinder.</div>
        <div v-else class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light"><tr><th>Customer</th><th>Cylinder</th><th>Mula</th><th class="text-end">Araw</th><th class="text-end">Deposit</th></tr></thead>
            <tbody>
              <tr v-for="l in loans.rows" :key="l._id" role="button" @click="router.push(`/customers/${l.customer}`)">
                <td><div class="fw-semibold">{{ l.customerName }}</div><div class="text-muted" style="font-size: 0.7rem;">{{ l.customerContact }}</div></td>
                <td>{{ l.brand }} {{ l.size }} <span v-if="l.source === 'OPENING'" class="badge text-bg-light border">Opening</span></td>
                <td class="text-nowrap">{{ fmtDay(l.borrowedAt) }}</td>
                <td class="text-end" :class="{ 'text-danger fw-semibold': l.days > 180 }">{{ l.days }}</td>
                <td class="text-end">{{ formatPeso(l.depositPaid) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="loans && loans.pages > 1" class="d-flex justify-content-between align-items-center px-3 py-2 border-top small">
          <span class="text-muted">{{ loans.total }} · page {{ loans.page }}/{{ loans.pages }}</span>
          <div class="btn-group btn-group-sm">
            <button class="btn btn-outline-secondary" :disabled="loans.page <= 1" @click="page--; loadLoans()">‹</button>
            <button class="btn btn-outline-secondary" :disabled="loans.page >= loans.pages" @click="page++; loadLoans()">›</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
