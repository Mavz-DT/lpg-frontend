<script setup>
// Editor ng due dates ng utang (0–5). v-model = rows [{ dueDay, amount }].
// Pantay ang hati bilang default; kapag binago ang halaga, "custom" na (hindi na awtomatikong hinahati).
import { ref, watch } from "vue";
import { MAX_DUE_DATES, makeRows, equalSplit } from "../utils/utangDue.js";
import { formatPeso } from "../composables/useMoney.js";

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  total: { type: Number, required: true },
  startDay: { type: String, required: true }, // petsa ng benta (simula ng bilang)
  allowNone: { type: Boolean, default: true },
  error: { type: String, default: "" },
});
const emit = defineEmits(["update:modelValue"]);
const custom = ref(false);
// Pinakabagong rows (para hindi ma-overwrite kapag sunod-sunod ang pagbabago bago mag-update ang parent)
let cur = props.modelValue;
watch(() => props.modelValue, (v) => { cur = v; });
const put = (rows) => { cur = rows; emit("update:modelValue", rows); };

function setCount(n) {
  custom.value = false;
  put(n ? makeRows(n, props.startDay, props.total) : []);
}
function equalize() {
  custom.value = false;
  const a = equalSplit(props.total, cur.length);
  put(cur.map((r, i) => ({ ...r, amount: a[i] })));
}
function setRow(i, key, val) {
  if (key === "amount") custom.value = true;
  put(cur.map((r, j) => (j === i ? { ...r, [key]: val } : r)));
}
// Nagbago ang utang (hal. dami o bayad) → hatiin ulit kung hindi custom
watch(() => props.total, () => { if (props.modelValue.length && !custom.value) equalize(); });
</script>

<template>
  <div class="due-editor border rounded-3 p-2 mb-2 bg-light-subtle">
    <div class="d-flex align-items-center justify-content-between flex-wrap gap-1 mb-1">
      <span class="small fw-semibold text-muted"><i class="bi bi-calendar2-week me-1"></i>Due dates ng utang<span v-if="allowNone"> (optional)</span></span>
      <div class="btn-group btn-group-sm" role="group" aria-label="Bilang ng due dates">
        <button v-if="allowNone" type="button" class="btn" :class="!modelValue.length ? 'btn-secondary' : 'btn-outline-secondary'" @click="setCount(0)">Wala</button>
        <button v-for="n in MAX_DUE_DATES" :key="n" type="button" class="btn" :class="modelValue.length === n ? 'btn-primary' : 'btn-outline-primary'"
          :aria-label="`${n} due date`" @click="setCount(n)">{{ n }}</button>
      </div>
    </div>
    <template v-if="modelValue.length">
      <div v-for="(r, i) in modelValue" :key="i" class="d-flex align-items-center gap-1 mb-1">
        <span class="small text-muted text-nowrap" style="width: 1.6rem">#{{ i + 1 }}</span>
        <input type="date" class="form-control form-control-sm" :min="startDay" :value="r.dueDay" :aria-label="`Petsa ng due date ${i + 1}`"
          @change="setRow(i, 'dueDay', $event.target.value)" />
        <div class="input-group input-group-sm" style="max-width: 9.5rem">
          <span class="input-group-text">₱</span>
          <input type="number" min="0" step="0.01" class="form-control" :value="r.amount" :aria-label="`Halaga ng due date ${i + 1}`"
            @input="setRow(i, 'amount', $event.target.value)" />
        </div>
      </div>
      <div class="d-flex justify-content-between align-items-center small">
        <span class="text-muted">Kabuuan: {{ formatPeso(total) }}<template v-if="modelValue.length > 1"> · {{ custom ? "custom na hati" : "pantay na hati" }}</template></span>
        <button v-if="custom && modelValue.length > 1" type="button" class="btn btn-link btn-sm p-0" @click="equalize">Pantay ulit</button>
      </div>
      <div v-if="error" class="text-danger small mt-1"><i class="bi bi-exclamation-circle me-1"></i>{{ error }}</div>
    </template>
  </div>
</template>
