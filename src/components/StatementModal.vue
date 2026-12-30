<script setup>
import { ref, computed, onMounted } from "vue";
import api, { errMsg } from "../services/api.js";
import { useAuthStore } from "../stores/auth.js";
import AppModal from "./AppModal.vue";
import ReceiptHeader from "./ReceiptHeader.vue";
import { statementLines, getPrinterWidth, setPrinterWidth, printStatementRawBT, printStatementSystem } from "../utils/receipt.js";

// "Singil sa utang": lahat ng hindi pa bayad ng isang customer, para i-print at ipangsingil
const props = defineProps({ customerId: { type: String, required: true } });
const emit = defineEmits(["close"]);

const auth = useAuthStore();
const st = ref(null);
const error = ref("");
const width = ref(getPrinterWidth());
const lines = computed(() => (st.value ? statementLines(st.value) : []));
function setWidth(w) { width.value = w; setPrinterWidth(w); }

onMounted(async () => {
  try { st.value = (await api.get(`/customers/${props.customerId}/statement`)).data; } catch (e) { error.value = errMsg(e); }
});
</script>

<template>
  <AppModal title="Singil sa utang" icon="bi-file-earmark-text" @close="emit('close')">
    <div v-if="error" class="alert alert-danger py-2 small mb-0">{{ error }}</div>
    <div v-else-if="!st" class="text-center py-4"><span class="spinner-border"></span></div>
    <div v-else-if="!st.rows.length" class="text-center text-muted small py-4">Walang utang ang customer na ito.</div>
    <template v-else>
      <div class="statement mx-auto small">
        <div class="text-center">
          <ReceiptHeader />
          <div class="fw-bold">SINGIL SA UTANG</div>
        </div>
        <hr class="my-1">
        <template v-for="(x, i) in lines" :key="i">
          <hr v-if="!x" class="my-1">
          <div v-else class="d-flex justify-content-between" :class="{ 'fw-bold': x.b, 'text-muted': x.sub, 'ps-2': x.l.startsWith('  ') }">
            <span>{{ x.l }}</span><span class="text-end ms-2">{{ x.r }}</span>
          </div>
        </template>
      </div>
      <div class="d-flex align-items-center gap-2 mt-3 small">
        <span class="text-muted">Lapad ng papel:</span>
        <div class="btn-group btn-group-sm">
          <button v-for="w in ['58', '80']" :key="w" class="btn" :class="width === w ? 'btn-secondary' : 'btn-outline-secondary'" @click="setWidth(w)">{{ w }}mm</button>
        </div>
      </div>
    </template>
    <template v-if="st?.rows.length" #footer>
      <button class="btn btn-outline-primary btn-sm" @click="printStatementRawBT(st, auth.receiptInfo, width)"><i class="bi bi-bluetooth me-1"></i>RawBT</button>
      <button class="btn btn-outline-primary btn-sm" @click="printStatementSystem(st, auth.receiptInfo, width)"><i class="bi bi-printer me-1"></i>USB / System</button>
    </template>
  </AppModal>
</template>

<style scoped>
.statement { max-width: 340px; font-family: "Courier New", monospace; }
</style>
