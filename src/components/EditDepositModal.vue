<script setup>
// ADMIN: i-edit ang deposit ng mga hawak na tangke (pagtatama ng rekord; hindi galaw ang kaha)
import { ref, computed } from "vue";
import api, { errMsg } from "../services/api.js";
import AppModal from "./AppModal.vue";
import { formatPeso } from "../composables/useMoney.js";

const props = defineProps({ loans: { type: Array, required: true } });
const emit = defineEmits(["close", "saved"]);

const amount = ref(props.loans.length === 1 ? String(props.loans[0].depositPaid || "") : "");
const note = ref("");
const err = ref("");
const saving = ref(false);

// Buod: "2 × Petron 11kg (₱0.00)" — para makita kung ano ang papalitan
const groups = computed(() => {
  const m = new Map();
  for (const l of props.loans) {
    const k = `${l.brand} ${l.size}|${l.depositPaid}`;
    const g = m.get(k) || { label: `${l.brand} ${l.size}`, from: l.depositPaid, qty: 0 };
    g.qty++;
    m.set(k, g);
  }
  return [...m.values()];
});
const valid = computed(() => amount.value !== "" && Number(amount.value) >= 0);
const newTotal = computed(() => Number(amount.value || 0) * props.loans.length);
const oldTotal = computed(() => props.loans.reduce((s, l) => s + (l.depositPaid || 0), 0));

async function save() {
  err.value = "";
  saving.value = true;
  try {
    const r = await api.post("/deposits/loans/edit", { ids: props.loans.map((l) => l._id), depositPaid: Number(amount.value), note: note.value });
    emit("saved", r.data);
  } catch (e) {
    err.value = errMsg(e);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <AppModal title="I-edit ang deposit" icon="bi-pencil-square" @close="emit('close')">
    <div v-if="err" class="alert alert-danger py-2 small">{{ err }}</div>
    <p class="small text-muted mb-2">
      Para itama ang deposit ng tangkeng hawak ng customer (hal. walang nailagay noon). Ito ang ire-refund kapag isinauli.
      <b>Hindi nito gagalawin ang Cash sa kaha.</b>
    </p>
    <ul class="small mb-2 ps-3">
      <li v-for="g in groups" :key="g.label + g.from">{{ g.qty }} × {{ g.label }} <span class="text-muted">(ngayon: {{ formatPeso(g.from) }} bawat isa)</span></li>
    </ul>
    <label class="form-label small fw-semibold">Tamang deposit (kada tangke)</label>
    <input v-model="amount" type="number" min="0" step="0.01" class="form-control form-control-sm mb-2" placeholder="hal. 1500" autofocus />
    <label class="form-label small fw-semibold">Note <span class="text-muted fw-normal">(optional)</span></label>
    <input v-model="note" type="text" maxlength="200" class="form-control form-control-sm mb-2" placeholder="hal. Hindi nailagay noong hiniram" />
    <div v-if="valid" class="small">
      Deposit liability: {{ formatPeso(oldTotal) }} → <b>{{ formatPeso(newTotal) }}</b>{{ " " }}
      <span class="text-muted">({{ loans.length }} tangke)</span>
    </div>
    <template #footer>
      <button class="btn btn-light btn-sm" @click="emit('close')">Cancel</button>
      <button class="btn btn-primary btn-sm fw-semibold" :disabled="!valid || saving" @click="save">
        <span v-if="saving" class="spinner-border spinner-border-sm me-1"></span>Save
      </button>
    </template>
  </AppModal>
</template>
