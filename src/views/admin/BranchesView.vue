<script setup>
// Multi-branch (ADMIN ng main): pinagsamang buod ng lahat ng branch, listahan ng branch,
// paghiling ng bagong branch (inaaprubahan ng SuperAdmin), at bayad kada branch.
import { ref, reactive, computed, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";
import { fmtBizDay } from "../../utils/tracking.js";
import BranchTransfers from "../../components/branches/BranchTransfers.vue";
import BranchCustomerSearch from "../../components/branches/BranchCustomerSearch.vue";
import BranchPriceCopy from "../../components/branches/BranchPriceCopy.vue";

const auth = useAuthStore();
const info = ref(null);
const ov = ref(null);
const loading = ref(true);
const ovLoading = ref(false);
const error = ref("");
const notice = ref("");
const tab = ref("summary");

const today = businessDay();
const monthStart = `${today.slice(0, 7)}-01`;
const range = reactive({ preset: "month", from: monthStart, to: today });
const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
function setPreset(p) {
  range.preset = p;
  if (p === "today") Object.assign(range, { from: today, to: today });
  if (p === "month") Object.assign(range, { from: monthStart, to: today });
  if (p === "last30") Object.assign(range, { from: addDays(today, -29), to: today });
}

const hasBranches = computed(() => (info.value?.branches || []).length > 0);
const pending = computed(() => (info.value?.requests || []).filter((r) => r.status === "PENDING"));
const history = computed(() => (info.value?.requests || []).filter((r) => r.status !== "PENDING"));

async function load() {
  loading.value = true;
  error.value = "";
  try {
    info.value = (await api.get("/branches")).data;
    if (!hasBranches.value && tab.value === 'summary') tab.value = 'list';
    if (hasBranches.value && info.value.canManage) await loadOverview();
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
async function loadOverview() {
  ovLoading.value = true;
  try {
    ov.value = (await api.get("/branches/overview", { params: { from: range.from, to: range.to } })).data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    ovLoading.value = false;
  }
}
watch(() => [range.from, range.to], () => { if (hasBranches.value && info.value?.canManage) loadOverview(); });
onMounted(load);

// ---- hiling
const form = reactive({ businessName: "", slug: "", address: "", contactNumber: "", note: "" });
const formErr = ref("");
const saving = ref(false);
const slugify = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
const slugTouched = ref(false);
watch(() => form.businessName, (v) => { if (!slugTouched.value) form.slug = slugify(v); });
async function submit() {
  formErr.value = "";
  saving.value = true;
  try {
    await api.post("/branches/requests", form);
    Object.assign(form, { businessName: "", slug: "", address: "", contactNumber: "", note: "" });
    slugTouched.value = false;
    notice.value = "Naipasa ang hiling. Aabisuhan ka kapag naaprubahan ng admin ng system.";
    await load();
  } catch (e) {
    formErr.value = errMsg(e);
  } finally {
    saving.value = false;
  }
}
async function cancel(r) {
  try { await api.post(`/branches/requests/${r.id}/cancel`); await load(); } catch (e) { error.value = errMsg(e); }
}

// ---- lipat
const switching = ref("");
async function go(id) {
  switching.value = id;
  try {
    await auth.switchBranch(id);
    window.location.href = "/dashboard";
  } catch (e) {
    error.value = errMsg(e);
    switching.value = "";
  }
}

const REQ_CLS = { PENDING: "text-bg-warning", APPROVED: "text-bg-success", REJECTED: "text-bg-danger", CANCELLED: "text-bg-secondary" };
const REQ_LABEL = { PENDING: "Naghihintay", APPROVED: "Naaprubahan", REJECTED: "Hindi naaprubahan", CANCELLED: "Kinansela" };
const ST_CLS = { ACTIVE: "text-bg-success", TRIAL: "text-bg-info", SUSPENDED: "text-bg-danger", EXPIRED: "text-bg-danger" };
const fmtAt = (d) => (d ? new Date(d).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Manila" }) : "—");
const money = (n) => formatPeso(n || 0);
const COLS = [
  ["revenue", "Benta"], ["profit", "Tubo sa benta"], ["totalExpenses", "Gastos"], ["netProfit", "Net kita"], ["cashOnHand", "Cash sa kaha"],
];
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <h5 class="fw-bold text-primary mb-0"><i class="bi bi-diagram-3 me-2"></i>Mga Branch</h5>
      <span v-if="info" class="small text-muted">Main: <b>{{ info.main.businessName }}</b></span>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="notice" class="alert alert-success py-2 small">{{ notice }}</div>
    <div v-if="loading" class="text-center py-5"><span class="spinner-border"></span></div>

    <div v-else-if="info && !info.canManage" class="alert alert-info small">
      Ang ADMIN ng main ({{ info.main.businessName }}) lang ang namamahala ng mga branch at nakakakita ng pinagsamang buod.
    </div>

    <template v-else-if="info">
      <ul class="nav nav-tabs small">
        <li v-if="hasBranches" class="nav-item"><button class="nav-link" :class="{ active: tab === 'summary' }" @click="tab = 'summary'">Lahat ng branch</button></li>
        <li v-if="hasBranches" class="nav-item"><button class="nav-link" :class="{ active: tab === 'stock' }" @click="tab = 'stock'">Stock kada branch</button></li>
        <li v-if="hasBranches" class="nav-item"><button class="nav-link" :class="{ active: tab === 'transfer' }" @click="tab = 'transfer'">Lipat ng stock</button></li>
        <li v-if="hasBranches" class="nav-item"><button class="nav-link" :class="{ active: tab === 'customers' }" @click="tab = 'customers'">Hanap ng customer</button></li>
        <li v-if="hasBranches" class="nav-item"><button class="nav-link" :class="{ active: tab === 'prices' }" @click="tab = 'prices'">Kopya ng presyo</button></li>
        <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'list' }" @click="tab = 'list'">Listahan at bayad</button></li>
        <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'request' }" @click="tab = 'request'">Humiling ng branch<span v-if="pending.length" class="badge text-bg-warning ms-1">{{ pending.length }}</span></button></li>
      </ul>
      <div class="card border-0 shadow-sm rounded-top-0 mb-3">
        <div class="card-body">
          <!-- ===== Pinagsamang buod ===== -->
          <template v-if="hasBranches && tab === 'summary'">
            <div class="d-flex flex-wrap gap-2 align-items-center mb-3">
              <div class="btn-group btn-group-sm" role="group" aria-label="Saklaw">
                <button v-for="p in [['today', 'Ngayon'], ['month', 'Ngayong buwan'], ['last30', '30 araw']]" :key="p[0]" type="button" class="btn" :class="range.preset === p[0] ? 'btn-primary' : 'btn-outline-primary'" @click="setPreset(p[0])">{{ p[1] }}</button>
              </div>
              <input v-model="range.from" type="date" class="form-control form-control-sm" style="width: 9.5rem;" aria-label="Mula" @change="range.preset = ''" />
              <span class="small text-muted">hanggang</span>
              <input v-model="range.to" type="date" class="form-control form-control-sm" style="width: 9.5rem;" aria-label="Hanggang" @change="range.preset = ''" />
              <span v-if="ovLoading" class="spinner-border spinner-border-sm text-muted"></span>
            </div>
            <div v-if="ov" class="table-responsive">
              <table class="table table-sm align-middle small mb-1">
                <thead class="table-light">
                  <tr><th>Branch</th><th class="text-end">Bilang</th><th v-for="c in COLS" :key="c[0]" class="text-end">{{ c[1] }}</th><th class="text-end">Utang ng customers</th><th class="text-end">Full / Empty</th><th></th></tr>
                </thead>
                <tbody>
                  <tr v-for="r in ov.rows" :key="r.tenant.id" :class="{ 'table-primary': r.tenant.id === info.current }">
                    <td class="fw-semibold">{{ r.tenant.isMain ? "★ " : "" }}{{ r.tenant.businessName }} <span v-if="r.tenant.inTrial" class="badge text-bg-info">trial</span></td>
                    <td class="text-end">{{ r.summary.salesCount }}</td>
                    <td v-for="c in COLS" :key="c[0]" class="text-end" :class="{ 'text-danger': c[0] === 'netProfit' && r.summary[c[0]] < 0 }">{{ money(r.summary[c[0]]) }}</td>
                    <td class="text-end">{{ money(r.debt) }} <span class="text-muted">({{ r.debtors }})</span></td>
                    <td class="text-end">{{ r.stock.full }} / {{ r.stock.empty }}</td>
                    <td class="text-end"><button v-if="r.tenant.id !== info.current" class="btn btn-outline-primary btn-sm py-0" :disabled="!!switching" @click="go(r.tenant.id)">Buksan</button><span v-else class="badge text-bg-primary">Narito ka</span></td>
                  </tr>
                </tbody>
                <tfoot class="fw-bold">
                  <tr><td>Kabuuan</td><td class="text-end">{{ ov.totals.summary.salesCount }}</td><td v-for="c in COLS" :key="c[0]" class="text-end">{{ money(ov.totals.summary[c[0]]) }}</td><td class="text-end">{{ money(ov.totals.debt) }}</td><td class="text-end">{{ ov.totals.stock.full }} / {{ ov.totals.stock.empty }}</td><td></td></tr>
                </tfoot>
              </table>
              <div class="small text-muted">{{ fmtBizDay(ov.from, true) }} – {{ fmtBizDay(ov.to, true) }}. Ang Net kita ay gaya ng Dashboard ng bawat branch (tubo − gastos − sahod − bills). Ang utang at stock ay ngayon.</div>
            </div>
          </template>

          <!-- ===== Stock kada branch ===== -->
          <template v-if="hasBranches && tab === 'stock' && ov">
            <div class="table-responsive">
              <table class="table table-sm align-middle small mb-1">
                <thead class="table-light">
                  <tr><th>Tangke</th><th v-for="r in ov.rows" :key="r.tenant.id" class="text-center">{{ r.tenant.businessName }}</th></tr>
                </thead>
                <tbody>
                  <tr v-for="m in ov.stockMatrix" :key="m.brand + m.size">
                    <td class="fw-semibold">{{ m.brand }} {{ m.size }}</td>
                    <td v-for="(x, i) in m.byBranch" :key="i" class="text-center">
                      <template v-if="x"><span :class="{ 'text-danger fw-bold': x.lowStock }">{{ x.full }}</span> <span class="text-muted">/ {{ x.empty }}</span></template>
                      <span v-else class="text-muted">—</span>
                    </td>
                  </tr>
                </tbody>
              </table>
              <div class="small text-muted">Full / Empty kada branch. Pula = mababa na ang stock (ayon sa low-stock alert ng branch).</div>
            </div>
          </template>

          <!-- ===== Phase 2 ===== -->
          <BranchTransfers v-if="hasBranches && tab === 'transfer'" :info="info" />
          <BranchCustomerSearch v-if="hasBranches && tab === 'customers'" :current="info.current" />
          <BranchPriceCopy v-if="hasBranches && tab === 'prices'" :info="info" />

          <!-- ===== Listahan at bayad ===== -->
          <template v-if="tab === 'list'">
            <div v-if="!hasBranches" class="text-muted small mb-3">Wala pang branch. Humiling sa tab na "Humiling ng branch".</div>
            <div v-else class="table-responsive mb-3">
              <table class="table table-sm align-middle small mb-0">
                <thead class="table-light"><tr><th>Branch</th><th>Business ID</th><th>Status</th><th>Trial hanggang</th><th></th></tr></thead>
                <tbody>
                  <tr>
                    <td class="fw-semibold">★ {{ info.main.businessName }} <span class="text-muted">(main)</span></td><td><code>{{ info.main.slug }}</code></td>
                    <td><span class="badge" :class="ST_CLS[info.main.status] || 'text-bg-secondary'">{{ info.main.status }}</span></td><td>—</td>
                    <td class="text-end"><button v-if="info.main.id !== info.current" class="btn btn-outline-primary btn-sm py-0" :disabled="!!switching" @click="go(info.main.id)">Buksan</button></td>
                  </tr>
                  <tr v-for="b in info.branches" :key="b.id">
                    <td class="fw-semibold">{{ b.businessName }}<div v-if="b.address" class="text-muted fw-normal">{{ b.address }}</div></td><td><code>{{ b.slug }}</code></td>
                    <td><span class="badge" :class="ST_CLS[b.status] || 'text-bg-secondary'">{{ b.status }}</span></td>
                    <td>{{ b.trialEndDate ? fmtBizDay(b.trialEndDate, true) : "—" }}</td>
                    <td class="text-end"><button v-if="b.id !== info.current && ['ACTIVE', 'TRIAL', 'EXPIRED'].includes(b.status)" class="btn btn-outline-primary btn-sm py-0" :disabled="!!switching" @click="go(b.id)">Buksan</button></td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="border rounded-3 p-3 small" style="max-width: 32rem;">
              <div class="fw-semibold mb-2"><i class="bi bi-cash-coin me-1"></i>Buwanang bayad</div>
              <div class="d-flex justify-content-between"><span>Monthly fee (main)</span><span>{{ money(info.billing.monthlyFee) }}</span></div>
              <div class="d-flex justify-content-between">
                <span>Branch fee × {{ info.billing.billedCount }} <span class="text-muted">({{ info.billing.branchFee === null ? "hindi pa nakatakda" : money(info.billing.branchFee) + " kada branch" }})</span></span>
                <span>{{ money(info.billing.branchTotal) }}</span>
              </div>
              <div class="d-flex justify-content-between fw-bold border-top mt-1 pt-1"><span>Kabuuan kada buwan</span><span>{{ money(info.billing.amountDue) }}</span></div>
              <div v-for="b in info.billing.branches.filter((x) => x.inTrial)" :key="b.id" class="text-muted mt-1">{{ b.businessName }}: libre pa (trial hanggang {{ fmtBizDay(b.trialEndDate, true) }})</div>
              <div class="text-muted mt-2">Isang bayad lang para sa lahat sa <router-link to="/billing">Billing</router-link>. Kapag hindi nakabayad, sabay na maka-lock ang main at mga branch.</div>
            </div>
          </template>

          <!-- ===== Humiling ===== -->
          <template v-if="tab === 'request'">
            <div class="row g-3">
              <div class="col-12 col-lg-6">
                <div class="fw-semibold small mb-2">Bagong branch</div>
                <label class="form-label small mb-0" for="brName">Pangalan ng branch</label>
                <input id="brName" v-model="form.businessName" type="text" maxlength="120" class="form-control form-control-sm mb-2" :placeholder="`hal. ${info.main.businessName} – Calamba`" />
                <label class="form-label small mb-0" for="brSlug">Business ID (para sa login ng staff ng branch)</label>
                <input id="brSlug" v-model="form.slug" type="text" maxlength="40" class="form-control form-control-sm mb-2" @input="slugTouched = true" />
                <label class="form-label small mb-0" for="brAddr">Address</label>
                <input id="brAddr" v-model="form.address" type="text" maxlength="200" class="form-control form-control-sm mb-2" />
                <label class="form-label small mb-0" for="brContact">Contact number</label>
                <input id="brContact" v-model="form.contactNumber" type="text" maxlength="30" class="form-control form-control-sm mb-2" />
                <label class="form-label small mb-0" for="brNote">Note sa admin ng system (optional)</label>
                <input id="brNote" v-model="form.note" type="text" maxlength="500" class="form-control form-control-sm mb-2" />
                <div v-if="formErr" class="alert alert-danger py-1 small">{{ formErr }}</div>
                <button class="btn btn-primary btn-sm" :disabled="saving || form.businessName.trim().length < 3 || form.slug.length < 3" @click="submit"><i class="bi bi-send me-1"></i>Ipadala ang hiling</button>
                <div class="small text-muted mt-2">
                  Pagka-approve: may libreng trial ang branch, at kokopyahin ang Settings at mga produkto (may presyo) ng main.
                  Pagkatapos ng trial, may dagdag na {{ info.billing.branchFee === null ? "branch fee" : money(info.billing.branchFee) }} kada buwan.
                </div>
              </div>
              <div class="col-12 col-lg-6">
                <div class="fw-semibold small mb-2">Mga hiling</div>
                <div v-if="!info.requests.length" class="text-muted small">Wala pa.</div>
                <div v-for="r in [...pending, ...history]" :key="r.id" class="border rounded-3 p-2 small mb-2">
                  <div class="d-flex justify-content-between gap-2">
                    <span class="fw-semibold">{{ r.businessName }} <code class="fw-normal">{{ r.slug }}</code></span>
                    <span class="badge" :class="REQ_CLS[r.status]">{{ REQ_LABEL[r.status] }}</span>
                  </div>
                  <div class="text-muted">{{ fmtAt(r.createdAt) }} · {{ r.requestedByName }}<template v-if="r.trialDays !== null && r.status === 'APPROVED'"> · {{ r.trialDays }} araw na trial</template></div>
                  <div v-if="r.reason" class="text-danger">Dahilan: {{ r.reason }}</div>
                  <button v-if="r.status === 'PENDING'" class="btn btn-link btn-sm text-danger p-0" @click="cancel(r)">Kanselahin</button>
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>
    </template>
  </div>
</template>
