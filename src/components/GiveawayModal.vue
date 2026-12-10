<script setup>
// "Magbigay ng Giveaway" — libreng regalo sa customer (Settings → Giveaways).
// Walang presyo; ibinabawas lang sa stock ng giveaway item at nakatala sa customer.
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../services/api.js";
import { useAuthStore } from "../stores/auth.js";
import AppModal from "./AppModal.vue";
import { fmtBizDay } from "../utils/tracking.js";
import { businessDay } from "../utils/phTime.js";

const props = defineProps({
  customerId: { type: String, required: true },
  customerName: { type: String, default: "" },
  saleId: { type: String, default: "" },
  saleNo: { type: Number, default: null },
});
const emit = defineEmits(["close", "done"]);
const auth = useAuthStore();
const today = businessDay();

const items = ref([]);
const received = ref([]);
const loading = ref(true);
const saving = ref(false);
const error = ref("");
const form = reactive({ itemId: "", qty: 1, day: today, note: "" });
const picked = computed(() => items.value.find((i) => i._id === form.itemId));
const year = computed(() => Number(form.day.slice(0, 4)));

onMounted(async () => {
  try {
    const [it, chk] = await Promise.all([
      api.get("/giveaways/items"),
      api.get("/giveaways/check", { params: { customer: props.customerId } }),
    ]);
    items.value = it.data;
    received.value = chk.data.received;
    form.itemId = items.value.find((i) => i.stock > 0)?._id || "";
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
});

async function save() {
  error.value = "";
  if (!form.itemId) { error.value = "Piliin ang item."; return; }
  saving.value = true;
  try {
    const { data } = await api.post("/giveaways", {
      customerId: props.customerId, itemId: form.itemId, qty: Number(form.qty) || 1, note: form.note,
      ...(auth.isAdmin && form.day !== today ? { day: form.day } : {}),
      ...(props.saleId ? { saleId: props.saleId } : {}),
    });
    emit("done", data.giveaway);
  } catch (e) {
    error.value = errMsg(e, "Hindi maitala.");
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <AppModal title="Magbigay ng Giveaway" icon="bi-gift" @close="emit('close')">
    <div v-if="loading" class="text-center py-3"><span class="spinner-border spinner-border-sm"></span></div>
    <template v-else>
      <div class="small mb-2">
        Para kay <b>{{ customerName }}</b><template v-if="saleNo"> · kasabay ng benta #{{ String(saleNo).padStart(6, "0") }}</template>.
        Libre ito: walang presyo, hindi kasama sa benta o kaha.
      </div>
      <div v-if="received.length" class="alert alert-warning py-2 small mb-2" role="alert">
        <i class="bi bi-exclamation-triangle me-1"></i><b>Nakatanggap na ngayong {{ year }}:</b>
        <span v-for="(r, i) in received" :key="i">{{ i ? ", " : " " }}{{ r.itemName }}<template v-if="r.qty > 1"> ×{{ r.qty }}</template> ({{ fmtBizDay(r.day, true) }})</span>
      </div>
      <div v-if="!items.length" class="alert alert-info py-2 small">
        Wala pang giveaway item. Magdagdag sa <router-link to="/giveaways?tab=items" @click="emit('close')">Giveaways → Items at stock</router-link>.
      </div>
      <template v-else>
        <label class="form-label small fw-semibold mb-1" for="gvItem">Item</label>
        <select id="gvItem" v-model="form.itemId" class="form-select form-select-sm mb-2">
          <option value="" disabled>Piliin…</option>
          <option v-for="i in items" :key="i._id" :value="i._id" :disabled="i.stock <= 0">{{ i.name }} — {{ i.stock }} na stock</option>
        </select>
        <div class="row g-2 mb-2">
          <div class="col-4">
            <label class="form-label small fw-semibold mb-1" for="gvQty">Dami</label>
            <input id="gvQty" v-model.number="form.qty" type="number" min="1" :max="picked?.stock || 1" class="form-control form-control-sm" />
          </div>
          <div v-if="auth.isAdmin" class="col-8">
            <label class="form-label small fw-semibold mb-1" for="gvDay">Petsa</label>
            <input id="gvDay" v-model="form.day" type="date" :max="today" class="form-control form-control-sm" />
          </div>
        </div>
        <label class="form-label small fw-semibold mb-1" for="gvNote">Note (optional)</label>
        <input id="gvNote" v-model="form.note" type="text" maxlength="200" class="form-control form-control-sm" placeholder="hal. Pamasko 2026" />
      </template>
      <div v-if="error" class="alert alert-danger py-2 small mt-2 mb-0">{{ error }}</div>
    </template>
    <template #footer>
      <button class="btn btn-light btn-sm" @click="emit('close')">Cancel</button>
      <button class="btn btn-success btn-sm fw-semibold" :disabled="saving || loading || !items.length || !form.itemId" @click="save">
        <i class="bi bi-gift me-1"></i>Itala ang giveaway
      </button>
    </template>
  </AppModal>
</template>
