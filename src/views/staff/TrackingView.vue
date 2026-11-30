<script setup>
import { ref, computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { formatPeso } from "../../composables/useMoney.js";
import { STATUS_META, STATUS_ORDER, fmtBizDay, dueText, tel } from "../../utils/tracking.js";

// ============================================================================
// Customer Tracking — konsumo ng bawat customer mula sa HULING 3 ORDER:
// gaano kadalas umorder, ilang tangke, kailan ang susunod, at sino ang overdue.
// ============================================================================

const router = useRouter();
const data = ref(null);
const error = ref("");
const loading = ref(false);
const status = ref("");
const type = ref("");
const q = ref("");

async function load() {
  loading.value = true;
  error.value = "";
  try { data.value = (await api.get("/customers/tracking")).data; } catch (e) { error.value = errMsg(e); } finally { loading.value = false; }
}

const types = computed(() => Object.keys(data.value?.byType || {}).sort((a, b) => a.localeCompare(b)));
const rows = computed(() => {
  if (!data.value) return [];
  const needle = q.value.trim().toLowerCase();
  return data.value.rows.filter((r) =>
    (!status.value || r.status === status.value)
    && (!type.value || (r.customerType || "(walang uri)") === type.value)
    && (!needle || r.name.toLowerCase().includes(needle) || (r.contactNumber || "").includes(needle)));
});
const CARDS = [["OVERDUE", "danger"], ["DUE", "warning"], ["LAPSED", "dark"], ["OK", "success"]];

onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-graph-up-arrow me-2 text-primary"></i>Customer Tracking</h5>
        <small class="text-muted">Gaano kadalas umorder ang bawat customer (huling 3 order) — kailan ang susunod, at sino ang overdue</small>
      </div>
      <button class="btn btn-outline-secondary btn-sm" :disabled="loading" @click="load"><i class="bi bi-arrow-clockwise me-1"></i>Refresh</button>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

    <div v-if="data" class="row g-2 mb-3">
      <div v-for="[k, color] in CARDS" :key="k" class="col-6 col-md-3">
        <button class="card border-0 shadow-sm w-100 text-start h-100" :class="{ 'border border-2 border-primary': status === k }" @click="status = status === k ? '' : k">
          <div class="card-body py-2">
            <small class="text-muted fw-semibold"><i :class="['bi', STATUS_META[k].icon, `text-${color}`, 'me-1']"></i>{{ STATUS_META[k].label }}</small>
            <div class="fs-4 fw-bold" :class="`text-${color}`">{{ data.counts[k] }}</div>
          </div>
        </button>
      </div>
    </div>

    <div class="d-flex flex-wrap gap-2 mb-2">
      <select v-model="status" class="form-select form-select-sm" style="max-width: 200px;" aria-label="Status">
        <option value="">Lahat ng status</option>
        <option v-for="s in STATUS_ORDER" :key="s" :value="s">{{ STATUS_META[s].label }} ({{ data?.counts[s] ?? 0 }})</option>
      </select>
      <select v-model="type" class="form-select form-select-sm" style="max-width: 200px;" aria-label="Uri ng customer">
        <option value="">Lahat ng uri</option>
        <option v-for="t in types" :key="t" :value="t">{{ t }} ({{ data.byType[t] }})</option>
      </select>
      <input v-model="q" type="search" class="form-control form-control-sm" style="max-width: 240px;" placeholder="Hanapin ang pangalan o numero" aria-label="Hanapin" />
    </div>

    <div class="card border-0 shadow-sm">
      <div v-if="loading && !data" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
      <div v-else-if="!rows.length" class="text-center text-muted py-5 small">Walang customer na tugma.</div>
      <div v-else class="table-responsive">
        <table class="table table-hover align-middle mb-0 small">
          <thead class="table-light">
            <tr>
              <th>Customer</th><th>Uri</th><th>Huling order</th><th>Kada</th><th class="text-center">Tangke / order</th>
              <th>Konsumo</th><th>Susunod na order</th><th>Status</th><th class="text-end">Utang</th><th></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r._id" role="button" @click="router.push(`/customers/${r._id}`)">
              <td><div class="fw-semibold">{{ r.name }}</div><div class="text-muted" style="font-size: 0.7rem;">{{ r.contactNumber }}</div></td>
              <td><span v-if="r.customerType" class="badge text-bg-light border">{{ r.customerType }}</span><span v-else class="text-muted">—</span></td>
              <td class="text-nowrap">{{ fmtBizDay(r.lastOrderDay) }} <span v-if="r.daysSinceLast !== null" class="text-muted">({{ r.daysSinceLast }}d)</span></td>
              <td class="text-nowrap">{{ r.avgGapDays !== null ? `~${r.avgGapDays} araw` : "—" }}</td>
              <td class="text-center">{{ r.avgTanks ?? "—" }}</td>
              <td class="text-nowrap">{{ r.daysPerTank !== null ? `1 tangke / ${r.daysPerTank} araw` : "—" }}</td>
              <td class="text-nowrap">
                <template v-if="r.expectedDay">{{ fmtBizDay(r.expectedDay) }} <span class="text-muted">({{ dueText(r.daysLeft) }})</span></template>
                <span v-else class="text-muted">—</span>
              </td>
              <td>
                <span class="badge" :class="STATUS_META[r.status].cls">{{ STATUS_META[r.status].label }}</span>
                <span v-if="r.estimate && ['OVERDUE', 'DUE'].includes(r.status)" class="text-muted ms-1" title="2 order lang — tantiya" style="font-size: 0.7rem;">tantiya</span>
              </td>
              <td class="text-end" :class="r.balance > 0 ? 'text-danger fw-semibold' : 'text-muted'">{{ formatPeso(r.balance) }}</td>
              <td class="text-end"><a v-if="tel(r.contactNumber)" :href="tel(r.contactNumber)" class="btn btn-sm btn-outline-success" aria-label="Tawagan" @click.stop><i class="bi bi-telephone"></i></a></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    <p class="small text-muted mt-2 mb-0">
      Ang "order" ay isang araw na may binili na gas (Refill, Swap, New Set, Borrow). Ginagamit ang huling 3 order sa nakaraang taon.
      "Malapit na" = inaasahan sa loob ng {{ data?.dueWindow ?? 2 }} araw.
    </p>
  </div>
</template>
