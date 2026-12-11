<script setup>
// Multi-branch Phase 2: kopyahin ang presyo ng branch na nakabukas sa napiling mga branch.
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";

const props = defineProps({ info: { type: Object, required: true } });
const today = businessDay();
const products = ref([]);
const picked = reactive({});
const targets = reactive({});
const effectiveDate = ref("");
const error = ref("");
const result = ref(null);
const saving = ref(false);

const currentName = computed(() => (props.info.current === props.info.main.id ? props.info.main.businessName : props.info.branches.find((b) => b.id === props.info.current)?.businessName || ""));
const others = computed(() => [
  { id: props.info.main.id, businessName: `★ ${props.info.main.businessName}`, status: props.info.main.status },
  ...props.info.branches,
].filter((b) => b.id !== props.info.current && ["ACTIVE", "TRIAL", "EXPIRED"].includes(b.status)));
const pickedIds = computed(() => products.value.filter((p) => picked[p._id]).map((p) => p._id));
const targetIds = computed(() => others.value.filter((b) => targets[b.id]).map((b) => b.id));
const allPicked = computed({
  get: () => products.value.length > 0 && pickedIds.value.length === products.value.length,
  set: (v) => products.value.forEach((p) => { picked[p._id] = v; }),
});

onMounted(async () => {
  try {
    const d = (await api.get("/products")).data;
    products.value = (d.products || d).filter((p) => p.active && p.refillPrice > 0);
    products.value.forEach((p) => { picked[p._id] = true; });
    others.value.forEach((b) => { targets[b.id] = true; });
  } catch (e) { error.value = errMsg(e); }
});

async function submit() {
  error.value = "";
  result.value = null;
  const names = others.value.filter((b) => targets[b.id]).map((b) => b.businessName).join(", ");
  if (!confirm(`Kopyahin ang presyo ng ${pickedIds.value.length} produkto mula sa ${currentName.value} papunta sa: ${names}?${effectiveDate.value && effectiveDate.value > today ? `\n\nMagsisimula sa ${effectiveDate.value}.` : ""}`)) return;
  saving.value = true;
  try {
    result.value = (await api.post("/branches/prices/copy", { targetIds: targetIds.value, productIds: pickedIds.value, effectiveDate: effectiveDate.value || undefined })).data;
  } catch (e) { error.value = errMsg(e); } finally { saving.value = false; }
}
</script>

<template>
  <div>
    <p class="small text-muted mb-2">Kinokopya ang presyo (Refill/Swap, New set, Deposit) ng <b>{{ currentName }}</b>. Hindi kasama ang puhunan, dahil may sariling average ang bawat branch. Para kumopya mula sa ibang branch, lumipat muna doon.</p>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div class="row g-3">
      <div class="col-12 col-lg-8">
        <div class="table-responsive">
          <table class="table table-sm align-middle small mb-0">
            <thead class="table-light"><tr><th style="width: 2rem;"><input v-model="allPicked" type="checkbox" class="form-check-input" aria-label="Piliin lahat" /></th><th>Produkto</th><th class="text-end">Refill/Swap</th><th class="text-end">New set</th><th class="text-end">Deposit</th></tr></thead>
            <tbody>
              <tr v-for="p in products" :key="p._id">
                <td><input v-model="picked[p._id]" type="checkbox" class="form-check-input" :aria-label="`${p.brand} ${p.size}`" /></td>
                <td class="fw-semibold">{{ p.brand }} {{ p.size }}</td>
                <td class="text-end">{{ formatPeso(p.refillPrice) }}</td>
                <td class="text-end">{{ p.newSetPrice ? formatPeso(p.newSetPrice) : "—" }}</td>
                <td class="text-end">{{ p.depositAmount ? formatPeso(p.depositAmount) : "—" }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <div class="col-12 col-lg-4">
        <div class="fw-semibold small mb-1">Kopyahin sa:</div>
        <div v-for="b in others" :key="b.id" class="form-check small">
          <input :id="`pc-${b.id}`" v-model="targets[b.id]" type="checkbox" class="form-check-input" />
          <label :for="`pc-${b.id}`" class="form-check-label">{{ b.businessName }}</label>
        </div>
        <label class="form-label small mb-0 mt-2" for="pcDate">Simula (blangko = ngayon)</label>
        <input id="pcDate" v-model="effectiveDate" type="date" :min="today" class="form-control form-control-sm mb-2" />
        <button class="btn btn-primary btn-sm w-100" :disabled="saving || !pickedIds.length || !targetIds.length" @click="submit"><i class="bi bi-files me-1"></i>Kopyahin ang presyo</button>
        <div v-if="result" class="border rounded-3 p-2 small mt-3">
          <div class="fw-semibold mb-1">{{ result.scheduled ? "Naka-schedule" : "Nakopya" }}</div>
          <div v-for="r in result.results" :key="r.id" class="mb-1">
            <b>{{ r.businessName }}</b>: {{ r.updated }} na-update, {{ r.skipped }} pareho na
            <div v-if="r.missing.length" class="text-warning-emphasis">Wala sa branch: {{ r.missing.join(", ") }} (idagdag muna sa Price Update ng branch, o ilipat ang stock)</div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
