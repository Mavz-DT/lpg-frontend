<script setup>
import { ref, reactive, watch, onMounted } from "vue";
import { useRouter, useRoute } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import CustomerPinMap from "../../components/CustomerPinMap.vue";
import CustomerDiscountFields from "../../components/CustomerDiscountFields.vue";
import { discountPayload } from "../../utils/customerDiscount.js";
import { formatPeso } from "../../composables/useMoney.js";

const router = useRouter();
const route = useRoute();
// Mensahe galing sa ibang page (hal. pagkatapos mag-delete ng customer)
const flash = ref(route.query.flash ? String(route.query.flash) : "");
if (flash.value) router.replace({ query: {} });
const q = ref("");
const filter = ref("all");
const type = ref(""); // uri ng customer ("" = lahat, "__none__" = walang uri)
const sort = ref("name");
const page = ref(1);
const data = ref(null);
const loading = ref(true);
const error = ref("");

let timer = null;
async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = (await api.get("/customers", { params: { q: q.value, filter: filter.value, type: type.value || undefined, sort: sort.value, page: page.value } })).data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
watch(q, () => { clearTimeout(timer); timer = setTimeout(() => { page.value = 1; load(); }, 300); });
watch([filter, type, sort], () => { page.value = 1; load(); });
const go = (p) => { page.value = p; load(); };

const heldText = (c) => (c.cylindersHeld || []).map((h) => `${h.brand} ${h.size} ×${h.qty}`).join(", ");
const ago = (d) => {
  if (!d) return "—";
  const days = Math.floor((Date.now() - new Date(d)) / 86400000);
  return days === 0 ? "ngayon" : `${days} araw`;
};

// ===== Bagong customer =====
const addOpen = ref(false);
const addErr = ref("");
const dup = ref(null);
const auth = useAuthStore();
// Kapareho ng Edit Customer form (maliban sa Active — laging active ang bago)
const blankForm = () => ({ name: "", contactNumber: "", address: "", notes: "", customerType: "", latitude: null, longitude: null, discounts: {} });
const form = reactive(blankForm());
function openAdd() {
  Object.assign(form, blankForm());
  addErr.value = "";
  dup.value = null;
  addOpen.value = true;
}
async function submitAdd(force = false) {
  addErr.value = "";
  try {
    const { discounts, ...profile } = form;
    const { data: c } = await api.post("/customers", { ...profile, priceDiscounts: discountPayload(discounts), force });
    addOpen.value = false;
    router.push(`/customers/${c._id}`);
  } catch (e) {
    if (e.response?.data?.code === "POSSIBLE_DUPLICATE") dup.value = e.response.data;
    else addErr.value = errMsg(e);
  }
}

onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-person-lines-fill me-2 text-primary"></i>Customers</h5>
        <small class="text-muted">Mga suki, utang, at hawak na cylinders</small>
      </div>
      <button class="btn btn-primary btn-sm fw-semibold" @click="openAdd"><i class="bi bi-person-plus me-1"></i>Bagong Customer</button>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success alert-dismissible py-2 small">{{ flash }}<button type="button" class="btn-close py-2" aria-label="Isara" @click="flash = ''"></button></div>

    <div v-if="data" class="row g-2 mb-3">
      <div class="col-6 col-lg-3">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Kabuuang utang</small>
          <div class="fs-5 fw-bold text-danger">{{ formatPeso(data.totals.balance) }}</div>
          <small class="text-muted">{{ data.totals.withDebt }} customer</small>
        </div></div>
      </div>
      <div class="col-6 col-lg-3">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Deposit na hawak (liability)</small>
          <div class="fs-5 fw-bold text-info-emphasis">{{ formatPeso(data.totals.depositHeld) }}</div>
          <router-link to="/deposits" class="small">Tingnan</router-link>
        </div></div>
      </div>
      <div class="col-6 col-lg-3">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Active na customers</small>
          <div class="fs-5 fw-bold">{{ data.totals.count }}</div>
        </div></div>
      </div>
      <div class="col-6 col-lg-3">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Follow-up</small>
          <div><router-link to="/follow-up" class="small fw-semibold"><i class="bi bi-telephone-outbound me-1"></i>Sino ang sisingilin / tatawagan</router-link></div>
        </div></div>
      </div>
    </div>

    <div class="card border-0 shadow-sm">
      <div class="card-body p-0">
        <div class="d-flex flex-wrap gap-2 p-2 border-bottom">
          <div class="input-group input-group-sm" style="max-width: 280px;">
            <span class="input-group-text"><i class="bi bi-search"></i></span>
            <input v-model="q" type="text" class="form-control" placeholder="Pangalan o numero" />
          </div>
          <select v-model="filter" class="form-select form-select-sm" style="width: auto;">
            <option value="all">Lahat</option>
            <option value="debt">May utang</option>
            <option value="held">May hawak na cylinder</option>
            <option value="inactive">Inactive</option>
          </select>
          <select v-model="type" class="form-select form-select-sm" style="width: auto;" aria-label="Uri ng customer">
            <option value="">Lahat ng uri</option>
            <option v-for="t in auth.settings.customerTypes || []" :key="t" :value="t">{{ t }}</option>
            <option value="__none__">Walang uri</option>
          </select>
          <select v-model="sort" class="form-select form-select-sm" style="width: auto;">
            <option value="name">A–Z</option>
            <option value="balance">Pinakamalaking utang</option>
            <option value="recent">Pinakabagong benta</option>
          </select>
        </div>

        <div v-if="loading" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
        <div v-else-if="!data?.rows.length" class="text-center text-muted py-5 small">Walang customer.</div>
        <div v-else class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr><th>Customer</th><th>Uri</th><th class="text-end">Utang</th><th class="text-end">Deposit</th><th>Hawak</th><th>Huling benta</th></tr>
            </thead>
            <tbody>
              <tr v-for="c in data.rows" :key="c._id" role="button" @click="router.push(`/customers/${c._id}`)">
                <td>
                  <div class="fw-semibold">{{ c.name }}</div>
                  <div class="text-muted" style="font-size: 0.7rem;">{{ c.contactNumber || "—" }}</div>
                </td>
                <td><span v-if="c.customerType" class="badge text-bg-info-subtle text-info-emphasis border border-info-subtle">{{ c.customerType }}</span><span v-else class="text-muted">—</span></td>
                <td class="text-end fw-semibold" :class="c.balance > 0 ? 'text-danger' : 'text-muted'">{{ formatPeso(c.balance) }}</td>
                <td class="text-end">{{ c.depositHeld > 0 ? formatPeso(c.depositHeld) : "—" }}</td>
                <td>{{ heldText(c) || "—" }}</td>
                <td class="text-nowrap">{{ ago(c.lastSaleAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="data && data.pages > 1" class="d-flex justify-content-between align-items-center px-3 py-2 border-top small">
          <span class="text-muted">{{ data.total }} customer · page {{ data.page }}/{{ data.pages }}</span>
          <div class="btn-group btn-group-sm">
            <button class="btn btn-outline-secondary" :disabled="data.page <= 1" @click="go(data.page - 1)">‹</button>
            <button class="btn btn-outline-secondary" :disabled="data.page >= data.pages" @click="go(data.page + 1)">›</button>
          </div>
        </div>
      </div>
    </div>

    <AppModal v-if="addOpen" title="Bagong Customer" icon="bi-person-plus" @close="addOpen = false">
      <div v-if="addErr" class="alert alert-danger py-2 small">{{ addErr }}</div>
      <div v-if="dup" class="alert alert-warning py-2 small">
        {{ dup.message }}
        <div class="mt-2 d-flex gap-2">
          <button class="btn btn-sm btn-warning" @click="router.push(`/customers/${dup.details._id}`)">Buksan ang existing</button>
          <button class="btn btn-sm btn-outline-secondary" @click="submitAdd(true)">Gumawa pa rin ng bago</button>
        </div>
      </div>
      <label class="form-label small fw-semibold">Pangalan *</label>
      <input v-model="form.name" type="text" maxlength="100" class="form-control form-control-sm mb-2" />
      <label class="form-label small fw-semibold">Contact number</label>
      <input v-model="form.contactNumber" type="tel" maxlength="30" class="form-control form-control-sm mb-2" />
      <label class="form-label small fw-semibold">Address</label>
      <input v-model="form.address" type="text" maxlength="200" class="form-control form-control-sm mb-2" />
      <label class="form-label small fw-semibold">Notes</label>
      <input v-model="form.notes" type="text" maxlength="300" class="form-control form-control-sm mb-2" />
      <label class="form-label small fw-semibold">Uri ng customer</label>
      <select v-model="form.customerType" class="form-select form-select-sm mb-2">
        <option value="">— Walang uri —</option>
        <option v-for="t in auth.settings.customerTypes || []" :key="t" :value="t">{{ t }}</option>
      </select>
      <CustomerDiscountFields v-model="form.discounts" />
      <CustomerPinMap v-model:latitude="form.latitude" v-model:longitude="form.longitude" class="mb-2" />
      <template #footer>
        <button class="btn btn-light btn-sm" @click="addOpen = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="form.name.trim().length < 2" @click="submitAdd(false)">Save</button>
      </template>
    </AppModal>
  </div>
</template>
