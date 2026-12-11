<script setup>
// Multi-branch Phase 2: hanapin ang suki sa LAHAT ng branch (utang, hulugan, hawak na tangke, deposit).
import { ref, watch } from "vue";
import { useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { formatPeso } from "../../composables/useMoney.js";

const props = defineProps({ current: { type: String, required: true } });
const auth = useAuthStore();
const router = useRouter();
const q = ref("");
const res = ref(null);
const loading = ref(false);
const error = ref("");
let timer = null;
watch(q, (v) => {
  clearTimeout(timer);
  if (v.trim().length < 2) { res.value = null; return; }
  timer = setTimeout(search, 350);
});
async function search() {
  loading.value = true;
  error.value = "";
  try { res.value = (await api.get("/branches/customers", { params: { q: q.value } })).data; } catch (e) { error.value = errMsg(e); } finally { loading.value = false; }
}
async function open(r) {
  if (r.tenant.id === props.current) return router.push(`/customers/${r.customer.id}`);
  try {
    await auth.switchBranch(r.tenant.id);
    window.location.href = `/customers/${r.customer.id}`;
  } catch (e) { error.value = errMsg(e); }
}
const fmtD = (d) => (d ? new Date(d).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Manila" }) : "—");
</script>

<template>
  <div>
    <div class="input-group input-group-sm mb-3" style="max-width: 28rem;">
      <span class="input-group-text"><i class="bi bi-search"></i></span>
      <input v-model="q" type="search" class="form-control" placeholder="Pangalan o numero ng customer" aria-label="Hanapin ang customer" />
      <span v-if="loading" class="input-group-text"><span class="spinner-border spinner-border-sm"></span></span>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="!res" class="small text-muted">Hiwalay ang listahan ng customer ng bawat branch. Dito, makikita kung may utang, hulugan o hawak na tangke ang isang suki sa kahit anong branch.</div>
    <div v-else-if="!res.rows.length" class="small text-muted">Walang tugma sa "{{ res.q }}".</div>
    <div v-else class="table-responsive">
      <table class="table table-sm align-middle small mb-1">
        <thead class="table-light"><tr><th>Branch</th><th>Customer</th><th class="text-end">Utang</th><th class="text-end">Hulugan</th><th>Hawak na tangke</th><th class="text-end">Deposit</th><th>Huling bili</th><th></th></tr></thead>
        <tbody>
          <tr v-for="r in res.rows" :key="r.tenant.id + r.customer.id">
            <td class="fw-semibold">{{ r.tenant.isMain ? "★ " : "" }}{{ r.tenant.businessName }}</td>
            <td>{{ r.customer.name }}<div class="text-muted">{{ [r.customer.contactNumber, r.customer.address].filter(Boolean).join(" · ") }}</div></td>
            <td class="text-end" :class="{ 'text-danger fw-semibold': r.customer.balance > 0 }">{{ formatPeso(r.customer.balance) }}</td>
            <td class="text-end">{{ r.customer.installmentCount ? formatPeso(r.customer.installmentBalance) : "—" }}</td>
            <td><template v-if="r.customer.heldCount"><div v-for="h in r.customer.cylindersHeld" :key="h.brand + h.size">{{ h.qty }}× {{ h.brand }} {{ h.size }}</div></template><span v-else class="text-muted">—</span></td>
            <td class="text-end">{{ r.customer.depositHeld ? formatPeso(r.customer.depositHeld) : "—" }}</td>
            <td class="text-nowrap">{{ fmtD(r.customer.lastSaleAt) }}</td>
            <td class="text-end"><button class="btn btn-outline-primary btn-sm py-0" @click="open(r)">Buksan</button></td>
          </tr>
        </tbody>
        <tfoot class="fw-bold"><tr><td colspan="2">Kabuuan</td><td class="text-end">{{ formatPeso(res.totals.balance) }}</td><td class="text-end">{{ formatPeso(res.totals.installmentBalance) }}</td><td>{{ res.totals.heldCount }} tangke</td><td colspan="3"></td></tr></tfoot>
      </table>
      <div class="small text-muted">Ang "Buksan" ay lilipat sa branch na iyon at bubuksan ang detalye ng customer.</div>
    </div>
  </div>
</template>
