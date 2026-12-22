<script setup>
import { ref, computed, onMounted } from "vue";
import api, { errMsg } from "../services/api.js";
import { formatPeso } from "../composables/useMoney.js";
import { minusMoney } from "../utils/customerDiscount.js";

// Discount kada tangke sa form ng customer. v-model = { [productId]: "20" }; current = Customer.priceDiscounts
const props = defineProps({ modelValue: { type: Object, required: true }, current: { type: Array, default: () => [] } });
const emit = defineEmits(["update:modelValue"]);
const products = ref([]);
const err = ref("");
const loading = ref(true);
const tanks = computed(() => products.value.filter((p) => p.kind !== "ACCESSORY" && p.active !== false));
const set = (id, v) => emit("update:modelValue", { ...props.modelValue, [id]: v });
const invalid = (p) => { const v = Number(props.modelValue[p._id] || 0); return v < 0 || v > p.refillPrice; };

onMounted(async () => {
  try { products.value = (await api.get("/products")).data; } catch (e) { err.value = errMsg(e); } finally { loading.value = false; }
});
</script>

<template>
  <fieldset class="border rounded-3 p-2 mb-2">
    <legend class="small fw-semibold float-none w-auto px-1 mb-0" style="font-size: 0.85rem;">Discount kada tangke</legend>
    <div class="small text-muted mb-1">Ibinabawas sa presyo ng gas tuwing oorder siya. Blangko = walang discount.</div>
    <div v-if="err" class="small text-danger">{{ err }}</div>
    <div v-else-if="loading" class="small text-muted">Kinukuha ang mga tangke…</div>
    <div v-else-if="!tanks.length" class="small text-muted">Wala pang active na tangke.</div>
    <div v-else class="disc-list">
      <div v-for="p in tanks" :key="p._id" class="d-flex align-items-center gap-2 py-1">
        <label class="flex-grow-1 small mb-0" :for="`disc-${p._id}`">
          <span class="fw-semibold">{{ p.brand }} {{ p.size }}</span>
          <span class="text-muted d-block" style="font-size: 0.72rem;">
            {{ formatPeso(p.refillPrice) }}<template v-if="Number(modelValue[p._id]) > 0 && !invalid(p)"> → <strong class="text-success">{{ formatPeso(minusMoney(p.refillPrice, modelValue[p._id])) }}</strong></template>
          </span>
        </label>
        <div class="input-group input-group-sm" style="width: 120px;">
          <span class="input-group-text">−₱</span>
          <input :id="`disc-${p._id}`" type="number" min="0" :max="p.refillPrice" step="0.01" class="form-control" :class="{ 'is-invalid': invalid(p) }"
            placeholder="0" :value="modelValue[p._id] ?? ''" @input="set(p._id, $event.target.value)" />
        </div>
      </div>
    </div>
  </fieldset>
</template>

<style scoped>
.disc-list { max-height: 220px; overflow-y: auto; }
</style>
