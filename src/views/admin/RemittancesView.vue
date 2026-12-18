<script setup>
import { ref, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import AppModal from "../../components/AppModal.vue";
import { formatPeso } from "../../composables/useMoney.js";

// Remittance: cash na nakolekta ng rider (COD) na iniaabot sa admin.
// Hanggang hindi natatanggap, HINDI pa ito kasama sa "cash sa kaha".
const pending = ref([]);
const history = ref([]);
const error = ref("");
const flash = ref("");
const fmt = (d) => new Date(d).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });

async function load() {
  try {
    const [p, h] = await Promise.all([api.get("/remittances/pending"), api.get("/remittances")]);
    pending.value = p.data;
    history.value = h.data;
  } catch (e) { error.value = errMsg(e); }
}

const target = ref(null);
const amount = ref("");
const notes = ref("");
const formErr = ref("");
function open(p) { target.value = p; amount.value = p.amount; notes.value = ""; formErr.value = ""; }
async function submit() {
  formErr.value = "";
  try {
    const { data } = await api.post("/remittances", { riderId: target.value.rider, amount: Number(amount.value), notes: notes.value });
    flash.value = `Natanggap ang ${formatPeso(data.amount)} mula kay ${data.riderName}${data.shortage > 0 ? ` (kulang ${formatPeso(data.shortage)})` : ""}.`;
    target.value = null;
    await load();
  } catch (e) { formErr.value = errMsg(e); }
}

onMounted(load);
</script>

<template>
  <div>
    <div class="mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-cash-coin me-2 text-primary"></i>Rider Remittance</h5>
      <small class="text-muted">Cash na nakolekta ng rider sa COD — tanggapin para pumasok sa "cash sa kaha"</small>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>

    <div class="card border-0 shadow-sm mb-3"><div class="card-body p-0">
      <div class="px-3 py-2 border-bottom fw-bold small">Hawak ng mga rider (hindi pa naiaabot)</div>
      <div v-if="!pending.length" class="text-center text-muted small py-4">Walang cash na hawak ang mga rider.</div>
      <div v-else class="table-responsive">
        <table class="table table-sm align-middle mb-0 small">
          <thead class="table-light"><tr><th>Rider</th><th class="text-end">Delivery</th><th class="text-end">Cash</th><th></th></tr></thead>
          <tbody>
            <tr v-for="p in pending" :key="String(p.rider)">
              <td class="fw-semibold">{{ p.riderName }}</td>
              <td class="text-end">{{ p.count }}</td>
              <td class="text-end fw-bold">{{ formatPeso(p.amount) }}</td>
              <td class="text-end"><button class="btn btn-sm btn-success" @click="open(p)">Tanggapin</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div></div>

    <div class="card border-0 shadow-sm"><div class="card-body p-0">
      <div class="px-3 py-2 border-bottom fw-bold small">Natanggap ngayong buwan</div>
      <div v-if="!history.length" class="text-center text-muted small py-4">Wala pa.</div>
      <div v-else class="table-responsive">
        <table class="table table-sm align-middle mb-0 small">
          <thead class="table-light"><tr><th>#</th><th>Kailan</th><th>Rider</th><th class="text-end">Inaasahan</th><th class="text-end">Natanggap</th><th class="text-end">Kulang</th><th>Tumanggap</th><th>Note</th></tr></thead>
          <tbody>
            <tr v-for="r in history" :key="r._id">
              <td>R-{{ String(r.remitNo).padStart(5, "0") }}</td>
              <td class="text-nowrap">{{ fmt(r.date) }}</td>
              <td>{{ r.riderName }}</td>
              <td class="text-end">{{ formatPeso(r.expected) }}</td>
              <td class="text-end fw-semibold">{{ formatPeso(r.amount) }}</td>
              <td class="text-end" :class="{ 'text-danger fw-semibold': r.shortage > 0 }">{{ r.shortage > 0 ? formatPeso(r.shortage) : "—" }}</td>
              <td>{{ r.receivedByName }}</td>
              <td class="text-muted">{{ r.notes }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div></div>

    <AppModal v-if="target" :title="`Tanggapin mula kay ${target.riderName}`" icon="bi-cash-coin" @close="target = null">
      <div v-if="formErr" class="alert alert-danger py-2 small">{{ formErr }}</div>
      <div class="d-flex justify-content-between mb-2"><span>Inaasahan ({{ target.count }} delivery)</span><strong>{{ formatPeso(target.amount) }}</strong></div>
      <label class="form-label small fw-semibold mb-0">Aktwal na natanggap</label>
      <div class="input-group mb-2"><span class="input-group-text">₱</span><input v-model="amount" type="number" min="0" step="0.01" class="form-control" /></div>
      <div v-if="Number(amount) < target.amount" class="alert alert-warning py-1 px-2 small">Kulang {{ formatPeso(Math.round((target.amount - Number(amount || 0)) * 100) / 100) }} — itatala bilang shortage.</div>
      <input v-model="notes" type="text" maxlength="200" class="form-control form-control-sm" placeholder="Note (optional)" />
      <template #footer>
        <button class="btn btn-light btn-sm" @click="target = null">Cancel</button>
        <button class="btn btn-success btn-sm fw-semibold" :disabled="amount === '' || Number(amount) < 0" @click="submit">Tanggapin</button>
      </template>
    </AppModal>
  </div>
</template>
