<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import { useRoute } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import CashDrawerButton from "../../components/CashDrawerButton.vue";
import { formatPeso } from "../../composables/useMoney.js";
import { fmtBizDay, dueText } from "../../utils/tracking.js";

// ============================================================================
// Hulugang tangke — listahan, schedule, pagtala ng hulog, at pagbawi (ADMIN).
// Ang lahat ng halaga (balanse, overdue, schedule) ay galing sa backend.
// ============================================================================

const auth = useAuthStore();
const route = useRoute();
const data = ref(null);
const error = ref("");
const flash = ref("");
const loading = ref(false);
const filter = ref(route.query.flag || "ACTIVE");
const q = ref("");
const FILTERS = [["ACTIVE", "Lahat ng active"], ["OVERDUE", "Overdue"], ["DUE", "Malapit na ang due"], ["COMPLETED", "Bayad na"], ["CANCELLED", "Binawi"], ["", "Lahat"]];
const FLAG = {
  OVERDUE: ["text-bg-danger", "Overdue"], DUE: ["text-bg-warning", "Malapit na"], ON_TRACK: ["text-bg-success", "On track"],
  COMPLETED: ["text-bg-primary", "Bayad na"], CANCELLED: ["text-bg-dark", "Binawi"], VOIDED: ["text-bg-secondary", "Voided"],
};
const METHODS = [["CASH", "Cash"], ["GCASH", "GCash"], ["BANK", "Bank"]];
const fmtDate = (d) => new Date(d).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Manila" });
function notify(m) { flash.value = m; setTimeout(() => { if (flash.value === m) flash.value = ""; }, 5000); }

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const f = filter.value;
    const params = ["OVERDUE", "DUE"].includes(f) ? { flag: f } : f ? { status: f } : {};
    data.value = (await api.get("/installments", { params })).data;
  } catch (e) { error.value = errMsg(e); } finally { loading.value = false; }
}
watch(filter, load);
const rows = computed(() => {
  const n = q.value.trim().toLowerCase();
  return (data.value?.rows || []).filter((r) => !n || r.customerName.toLowerCase().includes(n) || String(r.planNo) === n);
});

// ===== Detail =====
const detail = ref(null);
const detErr = ref("");
const pay = reactive({ amount: "", method: "CASH", refNo: "", note: "" });
function openDetail(r) {
  detail.value = r;
  detErr.value = "";
  Object.assign(pay, { amount: "", method: "CASH", refNo: "", note: "" });
}
async function after(updated, msg) {
  detail.value = updated;
  notify(msg);
  await load();
}
async function addPay() {
  detErr.value = "";
  try {
    const { data: p } = await api.post(`/installments/${detail.value._id}/payments`, { amount: Number(pay.amount), method: pay.method, refNo: pay.refNo, note: pay.note });
    Object.assign(pay, { amount: "", refNo: "", note: "" });
    await after(p, p.status === "COMPLETED" ? `Bayad na nang buo ang hulugan #${p.planNo} — sa customer na ang tangke.` : `Naitala ang hulog. Balanse: ${formatPeso(p.balance)}.`);
  } catch (e) { detErr.value = errMsg(e, "Hindi ma-save ang hulog."); }
}
async function voidPay(pm) {
  const reason = prompt(`I-void ang hulog na ${formatPeso(pm.amount)}? Dahilan:`);
  if (!reason) return;
  try { await after((await api.post(`/installments/${detail.value._id}/payments/${pm._id}/void`, { reason })).data, "Na-void ang hulog."); } catch (e) { detErr.value = errMsg(e); }
}
async function repossess() {
  const reason = prompt(`Bawiin ang tangke (hulugan #${detail.value.planNo})? Hindi na ito itutuloy at ang naibayad ay mananatiling benta. Dahilan:`);
  if (!reason) return;
  const full = confirm("May laman pa ba ang tangke na ibinalik? OK = may laman (FULL), Cancel = walang laman (EMPTY)");
  try { await after((await api.post(`/installments/${detail.value._id}/repossess`, { reason, condition: full ? "FULL" : "EMPTY" })).data, "Binawi ang tangke at naibalik sa inventory."); } catch (e) { detErr.value = errMsg(e); }
}
// Maling OPENING na hulugan (ADMIN) — mabubura kapag wala pang hulog sa system
async function voidOpening() {
  const reason = prompt(`Burahin ang opening na hulugan #${detail.value.planNo}? Babawasan ang "Nasa Customer" sa inventory. Dahilan:`);
  if (!reason) return;
  try { await after((await api.post(`/installments/${detail.value._id}/void-opening`, { reason })).data, "Nabura ang opening na hulugan."); } catch (e) { detErr.value = errMsg(e); }
}
const PAY_KIND = { DOWN: "Downpayment", REGULAR: "Hulog", OPENING: "Bago ang system" };
const flagOf = (r) => FLAG[r.state.flag] || FLAG[r.status];

onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-calendar2-check me-2 text-primary"></i>Hulugang Tangke</h5>
        <small class="text-muted">Mga tangkeng hinuhulugan — schedule, balanse, at sino ang overdue. Nagsisimula sa Daily Sales → Hulugan (ang dating hulugan: Customer → Admin → Opening na hulugan).</small>
      </div>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>
    <div v-if="!auth.settings.enableInstallment" class="alert alert-info py-2 small">
      <i class="bi bi-info-circle me-1"></i>Naka-off ang hulugan. <template v-if="auth.isAdmin">I-on sa <router-link to="/settings">Settings</router-link>.</template><template v-else>Ipa-on sa admin sa Settings.</template>
    </div>

    <div v-if="data" class="row g-2 mb-3">
      <div class="col-6 col-md-3"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
        <small class="text-muted fw-semibold">Active na hulugan</small><div class="fs-4 fw-bold">{{ data.summary.active }}</div>
      </div></div></div>
      <div class="col-6 col-md-3"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
        <small class="text-muted fw-semibold">Kabuuang balanse</small><div class="fs-4 fw-bold text-primary">{{ formatPeso(data.summary.balance) }}</div>
      </div></div></div>
      <div class="col-6 col-md-3"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
        <small class="text-muted fw-semibold">Overdue</small><div class="fs-4 fw-bold text-danger">{{ formatPeso(data.summary.overdue) }}</div>
        <small class="text-muted">{{ data.summary.overdueCount }} customer</small>
      </div></div></div>
      <div class="col-6 col-md-3"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
        <small class="text-muted fw-semibold">Malapit na ang due</small><div class="fs-4 fw-bold text-warning">{{ data.summary.dueCount }}</div>
      </div></div></div>
    </div>

    <div class="d-flex flex-wrap gap-2 mb-2">
      <select v-model="filter" class="form-select form-select-sm" style="max-width: 220px;" aria-label="Filter">
        <option v-for="f in FILTERS" :key="f[0]" :value="f[0]">{{ f[1] }}</option>
      </select>
      <input v-model="q" type="search" class="form-control form-control-sm" style="max-width: 240px;" placeholder="Pangalan o plan no." aria-label="Hanapin" />
    </div>

    <div class="card border-0 shadow-sm">
      <div v-if="loading && !data" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
      <div v-else-if="!rows.length" class="text-center text-muted py-5 small">Walang hulugan na tugma.</div>
      <div v-else class="table-responsive">
        <table class="table table-hover align-middle mb-0 small">
          <thead class="table-light"><tr>
            <th>#</th><th>Customer</th><th>Tangke</th><th class="text-end">Presyo</th><th class="text-end">Nabayaran</th><th class="text-end">Balanse</th>
            <th>Susunod na hulog</th><th class="text-end">Overdue</th><th>Status</th>
          </tr></thead>
          <tbody>
            <tr v-for="r in rows" :key="r._id" role="button" :class="{ 'opacity-50': ['VOIDED', 'CANCELLED'].includes(r.status) }" @click="openDetail(r)">
              <td class="fw-semibold">{{ r.planNo }}<span v-if="r.source === 'OPENING'" class="badge text-bg-light border ms-1" title="Galing sa kuwaderno (bago ang system)">Opening</span></td>
              <td>{{ r.customerName }}</td>
              <td class="text-nowrap">{{ r.brand }} {{ r.size }}</td>
              <td class="text-end">{{ formatPeso(r.totalPrice) }}</td>
              <td class="text-end">{{ formatPeso(r.amountPaid) }} <span class="text-muted">({{ r.state.paidCount }}/{{ r.months }})</span></td>
              <td class="text-end fw-semibold" :class="r.balance > 0 ? 'text-primary' : 'text-muted'">{{ formatPeso(r.balance) }}</td>
              <td class="text-nowrap">
                <template v-if="r.state.next">{{ formatPeso(r.state.next.left) }} · {{ fmtBizDay(r.state.next.dueDay, true) }} <span class="text-muted">({{ dueText(r.state.next.daysLeft) }})</span></template>
                <span v-else class="text-muted">—</span>
              </td>
              <td class="text-end" :class="r.state.overdue ? 'text-danger fw-semibold' : 'text-muted'">{{ r.state.overdue ? formatPeso(r.state.overdue) : "—" }}</td>
              <td><span class="badge" :class="flagOf(r)[0]">{{ flagOf(r)[1] }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- ===== Detail ===== -->
    <AppModal v-if="detail" :title="`Hulugan #${detail.planNo} · ${detail.customerName}`" icon="bi-calendar2-check" size="modal-lg" @close="detail = null">
      <div v-if="detErr" class="alert alert-danger py-2 small">{{ detErr }}</div>
      <div class="d-flex flex-wrap gap-3 small mb-2">
        <div><span class="text-muted">Tangke:</span> <strong>{{ detail.brand }} {{ detail.size }}</strong></div>
        <div><span class="text-muted">Simula:</span> {{ fmtBizDay(detail.startDay, true) }} <template v-if="detail.source === 'OPENING'"><span class="badge text-bg-light border">Opening</span> (galing sa kuwaderno)</template><template v-else>(benta #{{ detail.saleNo }})</template></div>
        <div><span class="text-muted">Presyo:</span> {{ formatPeso(detail.totalPrice) }} <span v-if="detail.markup" class="text-muted">(cash {{ formatPeso(detail.cashPrice) }} + patong {{ formatPeso(detail.markup) }})</span></div>
        <div><span class="badge" :class="flagOf(detail)[0]">{{ flagOf(detail)[1] }}</span></div>
      </div>
      <div v-if="detail.status === 'CANCELLED'" class="alert alert-dark py-1 px-2 small">Binawi {{ fmtDate(detail.cancelledAt) }}: {{ detail.cancelReason }}</div>
      <div v-if="detail.status === 'COMPLETED'" class="alert alert-primary py-1 px-2 small"><i class="bi bi-check-circle me-1"></i>Bayad na nang buo {{ fmtDate(detail.completedAt) }} — sa customer na ang tangke.</div>

      <div class="row g-2 small mb-3">
        <div v-if="detail.source === 'OPENING'" class="col-4"><div class="text-muted">Bago ang system</div><div class="fw-bold">{{ formatPeso(detail.payments.filter((x) => x.kind === 'OPENING').reduce((s, x) => s + x.amount, 0)) }}</div></div>
        <div v-else class="col-4"><div class="text-muted">Downpayment</div><div class="fw-bold">{{ formatPeso(detail.downpayment) }}</div></div>
        <div class="col-4"><div class="text-muted">Nabayaran</div><div class="fw-bold text-success">{{ formatPeso(detail.amountPaid) }}</div></div>
        <div class="col-4"><div class="text-muted">Balanse</div><div class="fw-bold text-primary">{{ formatPeso(detail.balance) }}</div></div>
      </div>

      <h6 class="fw-bold small mb-1">Schedule</h6>
      <div class="table-responsive">
        <table class="table table-sm small align-middle">
          <thead class="table-light"><tr><th>#</th><th>Due</th><th class="text-end">Hulog</th><th class="text-end">Bayad</th><th class="text-end">Kulang</th><th></th></tr></thead>
          <tbody>
            <tr v-for="it in detail.state.items" :key="it.no" :class="{ 'table-danger': it.late && detail.status === 'ACTIVE', 'text-muted': it.left === 0 }">
              <td>{{ it.no }}</td>
              <td>{{ fmtBizDay(it.dueDay, true) }}</td>
              <td class="text-end">{{ formatPeso(it.amount) }}</td>
              <td class="text-end">{{ formatPeso(it.paid) }}</td>
              <td class="text-end fw-semibold">{{ it.left ? formatPeso(it.left) : "—" }}</td>
              <td><i v-if="it.left === 0" class="bi bi-check-circle-fill text-success"></i><span v-else-if="it.late && detail.status === 'ACTIVE'" class="badge text-bg-danger">Lampas</span></td>
            </tr>
          </tbody>
        </table>
      </div>

      <h6 class="fw-bold small mb-1">Mga bayad</h6>
      <div v-if="!detail.payments.length" class="text-muted small mb-2">Wala pa.</div>
      <table v-else class="table table-sm small align-middle mb-2">
        <tbody>
          <tr v-for="pm in detail.payments" :key="pm._id" :class="{ 'text-decoration-line-through text-muted': pm.voided }">
            <td class="text-nowrap">{{ fmtDate(pm.paidAt) }}</td>
            <td><span class="badge text-bg-light border">{{ PAY_KIND[pm.kind] || "Hulog" }}</span> <template v-if="pm.kind !== 'OPENING'">{{ METHODS.find((m) => m[0] === pm.method)?.[1] }} {{ pm.refNo }}</template></td>
            <td class="text-muted">{{ pm.note }}<span v-if="pm.voided"> · void: {{ pm.voidReason }}</span></td>
            <td class="text-end fw-semibold">{{ formatPeso(pm.amount) }}</td>
            <td class="text-end"><button v-if="!pm.voided && pm.kind === 'REGULAR' && detail.status !== 'VOIDED'" class="btn btn-link btn-sm text-danger p-0" @click="voidPay(pm)">Void</button></td>
          </tr>
        </tbody>
      </table>

      <div v-if="detail.status === 'ACTIVE'" class="row g-2 align-items-end border rounded-3 p-2 mx-0">
        <div class="col-6 col-md-3">
          <label class="form-label small mb-0 text-muted" for="hAmt">Halaga ng hulog</label>
          <input id="hAmt" v-model="pay.amount" type="number" min="0" step="0.01" class="form-control form-control-sm" :placeholder="String(detail.state.next?.left ?? detail.balance)" />
        </div>
        <div class="col-6 col-md-3">
          <label class="form-label small mb-0 text-muted" for="hMethod">Paraan</label>
          <select id="hMethod" v-model="pay.method" class="form-select form-select-sm"><option v-for="m in METHODS" :key="m[0]" :value="m[0]">{{ m[1] }}</option></select>
        </div>
        <div class="col-6 col-md-3">
          <label class="form-label small mb-0 text-muted" for="hRef">Ref no.</label>
          <input id="hRef" v-model="pay.refNo" type="text" maxlength="60" class="form-control form-control-sm" :disabled="pay.method === 'CASH'" />
        </div>
        <div class="col-6 col-md-3">
          <button class="btn btn-success btn-sm w-100 fw-semibold" :disabled="!(Number(pay.amount) > 0)" @click="addPay">Itala ang hulog</button>
        </div>
        <div class="col-12 small">
          <CashDrawerButton v-if="pay.method === 'CASH'" class="float-end" align="end" up :reason="`Hulog #${detail.planNo}`" />
          <button v-if="detail.state.next" class="btn btn-link btn-sm p-0 me-3" @click="pay.amount = detail.state.next.left">Susunod na hulog ({{ formatPeso(detail.state.next.left) }})</button>
          <button v-if="detail.state.overdue" class="btn btn-link btn-sm p-0 me-3" @click="pay.amount = detail.state.overdue">Lahat ng overdue ({{ formatPeso(detail.state.overdue) }})</button>
          <button class="btn btn-link btn-sm p-0" @click="pay.amount = detail.balance">Bayaran lahat ({{ formatPeso(detail.balance) }})</button>
        </div>
      </div>
      <template #footer>
        <router-link :to="`/customers/${detail.customer}`" class="btn btn-outline-secondary btn-sm me-auto" @click="detail = null"><i class="bi bi-person me-1"></i>Customer</router-link>
        <button v-if="auth.isAdmin && detail.status === 'ACTIVE' && detail.source === 'OPENING' && !detail.payments.some((x) => x.kind === 'REGULAR' && !x.voided)" class="btn btn-outline-secondary btn-sm" @click="voidOpening"><i class="bi bi-trash me-1"></i>Burahin (mali)</button>
        <button v-if="auth.isAdmin && detail.status === 'ACTIVE'" class="btn btn-outline-danger btn-sm" @click="repossess"><i class="bi bi-arrow-return-left me-1"></i>Bawiin ang tangke</button>
        <button class="btn btn-light btn-sm" @click="detail = null">Isara</button>
      </template>
    </AppModal>
  </div>
</template>
