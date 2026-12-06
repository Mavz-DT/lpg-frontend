<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import { useRoute } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import AppModal from "../../components/AppModal.vue";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";

// ============================================================================
// Loans / Cash Advance ng lahat ng empleyado.
//   Galing: Owner o Kaha. Walang fixed na schedule ng bayad — babayaran kapag handa:
//   cash na iaabot ng empleyado (sa Kaha o sa Owner) o kaltas sa sahod/payslip.
//   Ang Cash Advance na iniabot kasabay ng sahod ay kusang lumalabas dito.
// ============================================================================
const route = useRoute();
const today = businessDay();
const data = ref(null);
const loading = ref(true);
const error = ref("");
const flash = ref("");
const notify = (m) => { flash.value = m; setTimeout(() => { if (flash.value === m) flash.value = ""; }, 4000); };
const filter = reactive({ status: "ACTIVE", employee: route.query.employee || "", kind: "" });
const SOURCES = [["OWNER", "Owner"], ["KAHA", "Kaha"]];
const METHODS = [["CASH", "Cash"], ["GCASH", "GCash"], ["BANK", "Bank"]];
const KIND = { LOAN: ["Bale / Loan", "text-bg-primary"], CASH_ADVANCE: ["Cash Advance", "text-bg-info"] };

async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = (await api.get("/loans", { params: { ...(filter.status ? { status: filter.status } : {}), ...(filter.employee ? { employee: filter.employee } : {}), ...(filter.kind ? { kind: filter.kind } : {}) } })).data;
  } catch (e) { error.value = errMsg(e); } finally { loading.value = false; }
}
onMounted(load);

const rows = computed(() => data.value?.rows || []);
const employees = computed(() => data.value?.employees || []);
const psLabel = (id) => {
  const p = data.value?.payslips?.[String(id)];
  if (!p) return "payslip";
  return p.kind === "DAILY" ? `sahod ${p.from}` : `payslip ${p.from} – ${p.to}`;
};
const viaLabel = (x) => (x.via === "PAYSLIP" ? `Kinaltas sa ${psLabel(x.payslip)}` : x.via === "KAHA" ? "Cash → Kaha" : "Cash → Owner");
const open = ref({});
const toggle = (id) => { open.value[id] = !open.value[id]; };

// ---------- Bagong bale ----------
const adding = ref(false);
const nf = reactive({});
const nfErr = ref("");
const busy = ref(false);
function openAdd() {
  Object.assign(nf, { employeeId: filter.employee || "", kind: "LOAN", amount: "", day: today, source: "", method: "CASH", remarks: "" });
  nfErr.value = "";
  adding.value = true;
}
async function saveNew() {
  nfErr.value = "";
  if (!nf.employeeId) { nfErr.value = "Piliin ang empleyado."; return; }
  if (!(Number(nf.amount) > 0)) { nfErr.value = "Ilagay ang halaga."; return; }
  if (!nf.source) { nfErr.value = "Piliin kung saan galing: Owner o Kaha."; return; }
  busy.value = true;
  try {
    await api.post("/loans", { ...nf, amount: Number(nf.amount) });
    adding.value = false;
    notify("Naitala ang bale.");
    await load();
  } catch (e) { nfErr.value = errMsg(e); } finally { busy.value = false; }
}

// ---------- Bayad (cash) ----------
const paying = ref(null);
const pf = reactive({});
const pfErr = ref("");
function openPay(l) {
  Object.assign(pf, { amount: l.balance, day: today, via: "", method: "CASH", remarks: "" });
  pfErr.value = "";
  paying.value = l;
}
async function savePay() {
  pfErr.value = "";
  if (!(Number(pf.amount) > 0)) { pfErr.value = "Ilagay ang halaga ng bayad."; return; }
  if (!pf.via) { pfErr.value = "Saan napunta ang bayad: Kaha o Owner?"; return; }
  busy.value = true;
  try {
    await api.post(`/loans/${paying.value._id}/payments`, { ...pf, amount: Number(pf.amount) });
    notify(`Naitala ang bayad ni ${paying.value.employeeName}.`);
    paying.value = null;
    await load();
  } catch (e) { pfErr.value = errMsg(e); } finally { busy.value = false; }
}
async function removePay(l, x) {
  if (!confirm(`I-delete ang bayad na ${formatPeso(x.amount)}?`)) return;
  try { await api.delete(`/loans/${l._id}/payments/${x._id}`); await load(); } catch (e) { error.value = errMsg(e); }
}
async function removeLoan(l) {
  if (!confirm(`I-delete ang bale ni ${l.employeeName} na ${formatPeso(l.amount)}?`)) return;
  try { await api.delete(`/loans/${l._id}`); await load(); } catch (e) { error.value = errMsg(e); }
}
const paid = (l) => Math.round((l.amount - l.balance) * 100) / 100;
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold text-primary mb-0"><i class="bi bi-cash-coin me-2"></i>Loans &amp; Cash Advance</h5>
        <small class="text-muted">Bale ng mga empleyado — bayad sa cash o kaltas sa sahod/payslip</small>
      </div>
      <div class="d-flex flex-wrap gap-2">
        <router-link to="/salary" class="btn btn-outline-primary btn-sm"><i class="bi bi-table me-1"></i>Salary Table</router-link>
        <router-link to="/employees" class="btn btn-outline-secondary btn-sm"><i class="bi bi-people me-1"></i>Employees</router-link>
        <button class="btn btn-primary btn-sm fw-semibold" @click="openAdd"><i class="bi bi-plus-lg me-1"></i>Bagong Bale</button>
      </div>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>

    <div v-if="data" class="row g-3 mb-3">
      <div class="col-6 col-md-3"><div class="card border-0 shadow-sm rounded-4 text-center p-3 h-100"><div class="text-muted small">Kabuuang balanse</div><div class="fw-bold fs-5 text-danger">{{ formatPeso(data.summary.balance) }}</div></div></div>
      <div class="col-6 col-md-3"><div class="card border-0 shadow-sm rounded-4 text-center p-3 h-100"><div class="text-muted small">Aktibong bale</div><div class="fw-bold fs-5 text-primary">{{ data.summary.active }}</div></div></div>
      <div class="col-6 col-md-3"><div class="card border-0 shadow-sm rounded-4 text-center p-3 h-100"><div class="text-muted small">Naibigay ngayong buwan</div><div class="fw-bold fs-5 text-dark">{{ formatPeso(data.summary.givenThisMonth) }}</div></div></div>
      <div class="col-6 col-md-3"><div class="card border-0 shadow-sm rounded-4 text-center p-3 h-100"><div class="text-muted small">Nabayaran ngayong buwan</div><div class="fw-bold fs-5 text-success">{{ formatPeso(data.summary.paidThisMonth) }}</div></div></div>
    </div>

    <div class="card border-0 shadow-sm rounded-4 mb-3">
      <div class="card-body py-2 d-flex flex-wrap align-items-center gap-2">
        <div class="btn-group btn-group-sm" role="group" aria-label="Status">
          <button v-for="s in [['ACTIVE', 'May balanse'], ['SETTLED', 'Bayad na'], ['', 'Lahat']]" :key="s[0]" class="btn" :class="filter.status === s[0] ? 'btn-primary' : 'btn-outline-primary'" @click="filter.status = s[0]; load()">{{ s[1] }}</button>
        </div>
        <select v-model="filter.employee" class="form-select form-select-sm" style="width: auto; max-width: 220px;" aria-label="Empleyado" @change="load">
          <option value="">Lahat ng empleyado</option>
          <option v-for="e in employees" :key="e._id" :value="e._id">{{ e.name }}{{ e.active ? "" : " (inactive)" }}</option>
        </select>
        <select v-model="filter.kind" class="form-select form-select-sm" style="width: auto;" aria-label="Uri" @change="load">
          <option value="">Bale at Cash Advance</option><option value="LOAN">Bale / Loan lang</option><option value="CASH_ADVANCE">Cash Advance lang</option>
        </select>
      </div>
    </div>

    <div class="card shadow-sm border-0 rounded-4">
      <div class="card-header bg-white py-2 px-3 fw-semibold text-primary rounded-top-4"><i class="bi bi-list-ul me-2"></i>Mga Bale <span class="badge bg-primary-subtle text-primary-emphasis fw-normal ms-1">{{ rows.length }}</span></div>
      <div class="card-body p-0">
        <div v-if="loading" class="text-center py-5"><span class="spinner-border text-primary"></span></div>
        <div v-else-if="!rows.length" class="text-center text-muted py-5 small"><i class="bi bi-inbox d-block fs-3 mb-1"></i>Walang bale sa napili.</div>
        <div v-else class="table-responsive">
          <table class="table table-hover table-sm mb-0 small align-middle">
            <thead class="table-light">
              <tr><th class="ps-3">Petsa</th><th>Empleyado</th><th>Uri</th><th class="text-end">Halaga</th><th class="text-end">Nabayaran</th><th class="text-end">Balanse</th><th>Galing</th><th>Remarks</th><th class="text-end pe-3"></th></tr>
            </thead>
            <tbody>
              <template v-for="l in rows" :key="l._id">
                <tr :class="{ 'opacity-75': l.status === 'SETTLED' }">
                  <td class="ps-3 text-nowrap">{{ l.day }}</td>
                  <td class="text-nowrap"><router-link :to="`/employees/${l.employee}?tab=loans`" class="text-decoration-none fw-semibold">{{ l.employeeName }}</router-link></td>
                  <td><span class="badge" :class="KIND[l.kind || 'LOAN'][1]">{{ KIND[l.kind || "LOAN"][0] }}</span></td>
                  <td class="text-end">{{ formatPeso(l.amount) }}</td>
                  <td class="text-end text-success">{{ paid(l) ? formatPeso(paid(l)) : "–" }}</td>
                  <td class="text-end fw-bold" :class="l.balance > 0 ? 'text-danger' : 'text-success'">{{ l.balance > 0 ? formatPeso(l.balance) : "Bayad na" }}</td>
                  <td class="text-nowrap">{{ l.source === "KAHA" ? "Kaha" : "Owner" }}<span v-if="l.fromPayslip" class="text-muted"> · {{ psLabel(l.fromPayslip) }}</span></td>
                  <td class="text-muted">{{ l.remarks }}</td>
                  <td class="text-end pe-3 text-nowrap">
                    <button v-if="l.payments.length" class="btn btn-sm btn-outline-secondary me-1" :title="open[l._id] ? 'Itago ang mga bayad' : 'Tingnan ang mga bayad'" @click="toggle(l._id)">
                      <i :class="['bi', open[l._id] ? 'bi-chevron-up' : 'bi-clock-history']"></i> {{ l.payments.length }}
                    </button>
                    <button v-if="l.status === 'ACTIVE'" class="btn btn-sm btn-success me-1" title="Bayad (cash)" @click="openPay(l)"><i class="bi bi-cash me-1"></i>Bayad</button>
                    <button v-if="!l.payments.length && !l.fromPayslip" class="btn btn-sm btn-outline-danger" title="Delete" @click="removeLoan(l)"><i class="bi bi-trash"></i></button>
                  </td>
                </tr>
                <tr v-if="open[l._id]" class="table-light">
                  <td colspan="9" class="ps-4 py-2">
                    <div v-for="x in l.payments" :key="x._id" class="d-flex flex-wrap align-items-center gap-2 py-1">
                      <span class="text-nowrap">{{ x.day }}</span>
                      <span class="fw-semibold text-success">{{ formatPeso(x.amount) }}</span>
                      <span class="badge text-bg-light border">{{ viaLabel(x) }}</span>
                      <router-link v-if="x.via === 'PAYSLIP'" :to="`/employees/${l.employee}?tab=payslips`" class="small">Buksan</router-link>
                      <span class="text-muted">{{ x.remarks }}</span>
                      <button v-if="x.via !== 'PAYSLIP'" class="btn btn-sm btn-link text-danger p-0 ms-auto" title="Delete" @click="removePay(l, x)"><i class="bi bi-x-circle"></i></button>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </div>
    </div>
    <p class="small text-muted mt-2 mb-0">Ang bale ay pautang — hindi gastos sa Net kita. Kapag galing sa Kaha, ibabawas sa Cash sa kaha; kapag ibinalik sa Kaha, idadagdag. Para ikaltas sa sahod: sa <router-link to="/salary">Salary Table</router-link> (araw-araw) o sa Edit ng payslip.</p>

    <!-- Bagong bale -->
    <AppModal v-if="adding" title="Bagong Bale / Cash Advance" icon="bi-cash-coin" @close="adding = false">
      <div v-if="nfErr" class="alert alert-danger py-2 small">{{ nfErr }}</div>
      <div class="row g-2">
        <div class="col-12"><label class="form-label small fw-semibold" for="nEmp">Empleyado *</label>
          <select id="nEmp" v-model="nf.employeeId" class="form-select form-select-sm"><option value="">— Piliin —</option><option v-for="e in employees.filter((x) => x.active)" :key="e._id" :value="e._id">{{ e.name }}</option></select>
        </div>
        <div class="col-12">
          <label class="form-label small fw-semibold d-block">Uri</label>
          <div class="btn-group btn-group-sm" role="group" aria-label="Uri">
            <button v-for="(k, key) in KIND" :key="key" type="button" class="btn" :class="nf.kind === key ? 'btn-primary' : 'btn-outline-primary'" @click="nf.kind = key">{{ k[0] }}</button>
          </div>
        </div>
        <div class="col-6"><label class="form-label small fw-semibold" for="nAmt">Halaga *</label><div class="input-group input-group-sm"><span class="input-group-text">₱</span><input id="nAmt" v-model="nf.amount" type="number" min="0" step="0.01" class="form-control" /></div></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="nDay">Petsa</label><input id="nDay" v-model="nf.day" type="date" :max="today" class="form-control form-control-sm" /></div>
        <div class="col-12">
          <label class="form-label small fw-semibold d-block">Saan galing ang pera? *</label>
          <div class="btn-group btn-group-sm" role="group" aria-label="Galing">
            <button v-for="s in SOURCES" :key="s[0]" type="button" class="btn" :class="nf.source === s[0] ? 'btn-dark' : 'btn-outline-dark'" @click="nf.source = s[0]">{{ s[1] }}</button>
          </div>
          <select v-if="nf.source === 'KAHA'" v-model="nf.method" class="form-select form-select-sm d-inline-block ms-2" style="width: 100px;" aria-label="Paraan"><option v-for="m in METHODS" :key="m[0]" :value="m[0]">{{ m[1] }}</option></select>
          <div class="form-text">{{ nf.source === "KAHA" ? "Ibabawas sa Cash sa kaha." : nf.source === "OWNER" ? "Sariling pera ng may-ari — hindi apektado ang kaha." : "" }}</div>
        </div>
        <div class="col-12"><label class="form-label small fw-semibold" for="nRem">Remarks</label><input id="nRem" v-model="nf.remarks" maxlength="200" class="form-control form-control-sm" placeholder="hal. pang-ospital" /></div>
      </div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="adding = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="busy" @click="saveNew"><span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>Save</button>
      </template>
    </AppModal>

    <!-- Bayad (cash) -->
    <AppModal v-if="paying" :title="`Bayad ni ${paying.employeeName}`" icon="bi-cash" @close="paying = null">
      <div v-if="pfErr" class="alert alert-danger py-2 small">{{ pfErr }}</div>
      <p class="small mb-2">Balanse: <strong class="text-danger">{{ formatPeso(paying.balance) }}</strong> ({{ KIND[paying.kind || "LOAN"][0] }} {{ paying.day }})</p>
      <div class="row g-2">
        <div class="col-6"><label class="form-label small fw-semibold" for="pAmt">Halaga *</label><div class="input-group input-group-sm"><span class="input-group-text">₱</span><input id="pAmt" v-model="pf.amount" type="number" min="0" :max="paying.balance" step="0.01" class="form-control" /></div></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="pDay">Petsa</label><input id="pDay" v-model="pf.day" type="date" :max="today" class="form-control form-control-sm" /></div>
        <div class="col-12">
          <label class="form-label small fw-semibold d-block">Saan napunta ang bayad? *</label>
          <div class="btn-group btn-group-sm" role="group" aria-label="Napunta">
            <button v-for="s in [['KAHA', 'Kaha'], ['OWNER', 'Owner']]" :key="s[0]" type="button" class="btn" :class="pf.via === s[0] ? 'btn-dark' : 'btn-outline-dark'" @click="pf.via = s[0]">{{ s[1] }}</button>
          </div>
          <select v-if="pf.via === 'KAHA'" v-model="pf.method" class="form-select form-select-sm d-inline-block ms-2" style="width: 100px;" aria-label="Paraan"><option v-for="m in METHODS" :key="m[0]" :value="m[0]">{{ m[1] }}</option></select>
        </div>
        <div class="col-12"><label class="form-label small fw-semibold" for="pRem">Remarks</label><input id="pRem" v-model="pf.remarks" maxlength="120" class="form-control form-control-sm" /></div>
      </div>
      <div class="form-text">Para ikaltas na lang sa sahod, gamitin ang Salary Table o ang Edit ng payslip.</div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="paying = null">Cancel</button>
        <button class="btn btn-success btn-sm fw-semibold" :disabled="busy" @click="savePay"><span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>I-save ang bayad</button>
      </template>
    </AppModal>
  </div>
</template>
