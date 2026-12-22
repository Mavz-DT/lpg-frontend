<script setup>
import { ref, reactive, watch } from "vue";
import { useAuthStore } from "../stores/auth.js";
import api, { errMsg } from "../services/api.js";
import AppModal from "./AppModal.vue";
import CustomerDiscountFields from "./CustomerDiscountFields.vue";
import { discountPayload } from "../utils/customerDiscount.js";
import { formatPeso } from "../composables/useMoney.js";
import { offline, searchCachedCustomers, isNetworkError } from "../offline/sync.js";

// Customer autocomplete + mabilisang pagdagdag. v-model = customer object o null (walk-in)
const props = defineProps({ modelValue: { type: Object, default: null } });
const emit = defineEmits(["update:modelValue"]);

const q = ref("");
const results = ref([]);
const open = ref(false);
const searching = ref(false);
let timer = null;
let seq = 0;

watch(q, (v) => {
  clearTimeout(timer);
  if (!v.trim()) { results.value = []; return; }
  timer = setTimeout(async () => {
    const my = ++seq;
    searching.value = true;
    // Offline: hanap sa kopya ng customers sa device
    const local = async () => {
      const data = await searchCachedCustomers(auth, v.trim()).catch(() => []);
      if (my === seq) { results.value = data; open.value = true; }
    };
    try {
      if (!offline.online) { await local(); return; }
      const { data } = await api.get("/customers/search", { params: { q: v.trim() } });
      if (my === seq) { results.value = data; open.value = true; }
    } catch (e) {
      if (isNetworkError(e)) { offline.online = false; await local(); }
    } finally {
      if (my === seq) searching.value = false;
    }
  }, 250);
});

function pick(c) {
  emit("update:modelValue", c);
  q.value = "";
  results.value = [];
  open.value = false;
}
const clear = () => emit("update:modelValue", null);
const hide = () => setTimeout(() => { open.value = false; }, 200);
const heldText = (c) => (c.cylindersHeld || []).map((h) => `${h.brand} ${h.size} ×${h.qty}`).join(", ");

// ===== Quick add =====
const addOpen = ref(false);
const addErr = ref("");
const dup = ref(null);
const addBusy = ref(false);
const auth = useAuthStore();
const form = reactive({ name: "", contactNumber: "", address: "", customerType: "", discounts: {} });
function openAdd() {
  Object.assign(form, { name: q.value.trim(), contactNumber: "", address: "", customerType: "", discounts: {} });
  addErr.value = "";
  dup.value = null;
  addOpen.value = true;
}
async function submitAdd(force = false) {
  addErr.value = "";
  addBusy.value = true;
  try {
    const { discounts, ...profile } = form;
    const { data } = await api.post("/customers", { ...profile, priceDiscounts: discountPayload(discounts), force });
    addOpen.value = false;
    pick(data);
  } catch (e) {
    if (e.response?.data?.code === "POSSIBLE_DUPLICATE") dup.value = e.response.data;
    else addErr.value = errMsg(e, "Hindi maidagdag.");
  } finally {
    addBusy.value = false;
  }
}
async function useExisting() {
  try {
    const { data } = await api.get(`/customers/${dup.value.details._id}`);
    addOpen.value = false;
    pick(data);
  } catch (e) {
    addErr.value = errMsg(e);
  }
}
</script>

<template>
  <div>
    <!-- Napiling customer -->
    <div v-if="modelValue" class="border rounded-3 p-2 bg-white d-flex align-items-start gap-2">
      <i class="bi bi-person-circle fs-4 text-primary"></i>
      <div class="flex-grow-1 min-w-0">
        <div class="fw-semibold text-truncate">{{ modelValue.name }}
          <span v-if="modelValue.customerType" class="badge text-bg-info-subtle text-info-emphasis border border-info-subtle fw-normal ms-1"><i class="bi bi-tag me-1"></i>{{ modelValue.customerType }}</span>
        </div>
        <div class="small text-muted">{{ modelValue.contactNumber || "—" }}</div>
        <div class="d-flex flex-wrap gap-1 mt-1">
          <span class="badge" :class="modelValue.balance > 0 ? 'text-bg-danger' : 'text-bg-light border'">
            Utang {{ formatPeso(modelValue.balance) }}
          </span>
          <span v-if="modelValue.depositHeld > 0" class="badge text-bg-info">Deposit {{ formatPeso(modelValue.depositHeld) }}</span>
          <span v-if="heldText(modelValue)" class="badge text-bg-light border">Hawak: {{ heldText(modelValue) }}</span>
        </div>
      </div>
      <button class="btn btn-sm btn-outline-secondary" title="Walk-in na lang" @click="clear"><i class="bi bi-x-lg"></i></button>
    </div>

    <!-- Search -->
    <div v-else class="position-relative">
      <div class="input-group">
        <span class="input-group-text"><i class="bi bi-search"></i></span>
        <input v-model="q" type="text" class="form-control" placeholder="Customer (pangalan o numero) — blangko = Walk-in"
          autocomplete="off" @focus="open = !!results.length" @blur="hide" />
        <button class="btn btn-outline-primary" type="button" aria-label="Bagong customer" :title="offline.online ? 'Bagong customer' : 'Kailangan ng internet para magdagdag ng customer'" :disabled="!offline.online" @click="openAdd"><i class="bi bi-person-plus"></i></button>
      </div>
      <div v-if="open && q.trim()" class="position-absolute w-100 bg-white border rounded-3 shadow-sm mt-1 overflow-hidden" style="z-index: 20;">
        <div v-if="searching && !results.length" class="px-3 py-2 small text-muted">Hinahanap…</div>
        <button v-for="c in results" :key="c._id" type="button" class="dropdown-item px-3 py-2 border-bottom" @mousedown.prevent="pick(c)">
          <div class="fw-semibold small">{{ c.name }} <span class="text-muted fw-normal">{{ c.contactNumber }}</span>
            <span v-if="c.customerType" class="badge text-bg-info-subtle text-info-emphasis border border-info-subtle fw-normal ms-1">{{ c.customerType }}</span></div>
          <div class="text-muted" style="font-size: 0.7rem;">
            <span v-if="c.balance > 0" class="text-danger">Utang {{ formatPeso(c.balance) }} · </span>
            <span v-if="heldText(c)">Hawak: {{ heldText(c) }}</span>
          </div>
        </button>
        <button v-if="offline.online" type="button" class="dropdown-item px-3 py-2 small text-primary" @mousedown.prevent="openAdd">
          <i class="bi bi-person-plus me-1"></i>Bagong customer “{{ q.trim() }}”
        </button>
      </div>
    </div>

    <AppModal v-if="addOpen" title="Bagong Customer" icon="bi-person-plus" @close="addOpen = false">
      <div v-if="addErr" class="alert alert-danger py-2 small">{{ addErr }}</div>
      <div v-if="dup" class="alert alert-warning py-2 small">
        {{ dup.message }}
        <div class="mt-2 d-flex gap-2">
          <button class="btn btn-sm btn-warning" @click="useExisting">Gamitin ang existing</button>
          <button class="btn btn-sm btn-outline-secondary" @click="submitAdd(true)">Gumawa pa rin ng bago</button>
        </div>
      </div>
      <label class="form-label small fw-semibold">Pangalan *</label>
      <input v-model="form.name" type="text" maxlength="100" class="form-control form-control-sm mb-2" />
      <label class="form-label small fw-semibold">Contact number</label>
      <input v-model="form.contactNumber" type="tel" maxlength="30" class="form-control form-control-sm mb-2" />
      <label class="form-label small fw-semibold">Address</label>
      <input v-model="form.address" type="text" maxlength="200" class="form-control form-control-sm mb-2" />
      <label class="form-label small fw-semibold">Uri ng customer</label>
      <select v-model="form.customerType" class="form-select form-select-sm mb-2">
        <option value="">— Walang uri —</option>
        <option v-for="t in auth.settings.customerTypes || []" :key="t" :value="t">{{ t }}</option>
      </select>
      <CustomerDiscountFields v-model="form.discounts" />
      <template #footer>
        <button class="btn btn-light btn-sm" @click="addOpen = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="addBusy || form.name.trim().length < 2" @click="submitAdd(false)">
          <span v-if="addBusy" class="spinner-border spinner-border-sm me-1"></span>Save
        </button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.min-w-0 { min-width: 0; }
</style>
