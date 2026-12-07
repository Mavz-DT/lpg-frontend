<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";
import { printPayslip } from "../../utils/payslipPrint.js";

// ============================================================================
// Salary Table — para sa mga empleyadong binabayaran ARAW-ARAW (walang payslip na
// kailangang gawin). Kada araw: sahod mula attendance + OT, dagdag (Bonus, Allowance,
// Cash Advance) at bawas (SSS, PhilHealth, Pag-IBIG, kaltas sa bale) → Net → Bayaran.
// Ang Cash Advance ay nagiging bale sa Loans page.
// ============================================================================
const auth = useAuthStore();
const today = businessDay();
const addDays = (d, n) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const day = ref(today);
const data = ref(null);
const loading = ref(false);
const error = ref("");
const flash = ref("");
const notify = (m) => { flash.value = m; setTimeout(() => { if (flash.value === m) flash.value = ""; }, 4000); };
const STATUS = { PRESENT: ["Present", "success"], LATE: ["Late", "warning"], HALFDAY: ["Half day", "info"], OT: ["OT", "primary"], ABSENT: ["Absent", "danger"], RESTDAY: ["Rest day", "secondary"] };
const SOURCES = [["KAHA", "Kaha"], ["OWNER", "Owner"]];
const METHODS = [["CASH", "Cash"], ["GCASH", "GCash"], ["BANK", "Bank"]];

async function load() {
  loading.value = true;
  error.value = "";
  try { data.value = (await api.get("/salary", { params: { day: day.value } })).data; } catch (e) { error.value = errMsg(e); } finally { loading.value = false; }
}
watch(day, load);
onMounted(load);

const rows = computed(() => data.value?.rows || []);
const c = (v) => Math.round(Number(v || 0) * 100);
// Halaga ng row: mula sa daily slip kung meron na, kung wala pa ay sahod ng attendance
const view = (r) => {
  const s = r.slip;
  if (s) {
    return {
      base: s.totalBasePay - s.totalOtPay, ot: s.totalOtPay, bonus: s.bonus, allowance: s.otherAllowance + s.mealAllowance + s.totalAdjustments,
      ca: s.cashAdvance, gov: s.sss + s.philhealth + s.pagibig, loan: s.loanDeduction + s.otherDeduction, net: s.netPay,
    };
  }
  const pay = r.attendance?.pay || 0, ot = r.attendance?.otPay || 0;
  return { base: pay - ot, ot, bonus: 0, allowance: 0, ca: 0, gov: 0, loan: 0, net: pay };
};
const state = (r) => {
  if (!r.attendance) return "none";
  if (r.attendance.lockedBy) return "locked";
  if (r.slip?.paid) return "paid";
  return "open";
};
const totals = computed(() => {
  const t = { base: 0, ot: 0, bonus: 0, allowance: 0, ca: 0, gov: 0, loan: 0, net: 0 };
  for (const r of rows.value) if (r.attendance && !r.attendance.lockedBy) { const v = view(r); for (const k in t) t[k] += c(v[k]); }
  for (const k in t) t[k] /= 100;
  return t;
});
const openRows = computed(() => rows.value.filter((r) => state(r) === "open"));
const paidTotal = computed(() => rows.value.filter((r) => state(r) === "paid").reduce((s, r) => s + c(r.slip.netPay), 0) / 100);

// ---------- Edit / Bayaran ----------
const editing = ref(null);
const f = reactive({});
const edErr = ref("");
const busy = ref(false);
function openEdit(r) {
  const s = r.slip;
  Object.assign(f, {
    bonus: s?.bonus || "", bonusRemarks: s?.bonusRemarks || "", otherAllowance: s?.otherAllowance || "", otherAllowanceRemarks: s?.otherAllowanceRemarks || "",
    cashAdvance: s?.cashAdvance || "", sss: s?.sss || "", philhealth: s?.philhealth || "", pagibig: s?.pagibig || "",
    loan: s?.loan || "", loanDeduction: s?.loanDeduction || "", otherDeduction: s?.otherDeduction || "", otherDeductionRemarks: s?.otherDeductionRemarks || "",
    source: "", method: "CASH",
  });
  edErr.value = "";
  editing.value = r;
}
const useDefaults = () => { const d = editing.value.employee.defaults; Object.assign(f, { sss: d.sss || "", philhealth: d.philhealth || "", pagibig: d.pagibig || "" }); };
const hasDefaults = computed(() => { const d = editing.value?.employee.defaults; return d && (d.sss || d.philhealth || d.pagibig); });
const preview = computed(() => {
  const r = editing.value;
  if (!r) return 0;
  const pay = r.slip ? r.slip.totalBasePay + r.slip.totalAdjustments + r.slip.mealAllowance : r.attendance.pay;
  return (c(pay) + c(f.bonus) + c(f.otherAllowance) + c(f.cashAdvance) - c(f.sss) - c(f.philhealth) - c(f.pagibig) - c(f.loanDeduction) - c(f.otherDeduction)) / 100;
});
const selLoan = computed(() => editing.value?.loans.find((l) => l._id === f.loan));
const body = () => ({
  day: day.value, employeeId: editing.value.employee._id,
  bonus: f.bonus || 0, bonusRemarks: f.bonusRemarks, otherAllowance: f.otherAllowance || 0, otherAllowanceRemarks: f.otherAllowanceRemarks,
  cashAdvance: f.cashAdvance || 0, sss: f.sss || 0, philhealth: f.philhealth || 0, pagibig: f.pagibig || 0,
  loan: f.loan || null, loanDeduction: f.loan ? f.loanDeduction || 0 : 0, otherDeduction: f.otherDeduction || 0, otherDeductionRemarks: f.otherDeductionRemarks,
});
async function save(pay) {
  edErr.value = "";
  if (pay && !f.source) { edErr.value = "Piliin kung saan galing ang pambayad: Kaha o Owner."; return; }
  busy.value = true;
  try {
    await api.put("/salary", { ...body(), ...(pay ? { pay: { source: f.source, method: f.method } } : {}) });
    notify(pay ? `Bayad na ang sahod ni ${editing.value.employee.name}.` : `Na-save ang sahod ni ${editing.value.employee.name}.`);
    editing.value = null;
    await load();
  } catch (e) { edErr.value = errMsg(e); } finally { busy.value = false; }
}
async function unpay(r) {
  if (!confirm(`Ibalik sa "Hindi pa bayad" ang sahod ni ${r.employee.name}? Ibabalik din sa kaha at sa bale ang kaltas, at mabubura ang cash advance kung wala pang bayad.`)) return;
  try { await api.patch(`/payslips/${r.slip._id}/paid`, { paid: false }); await load(); } catch (e) { error.value = errMsg(e); }
}
async function reset(r) {
  if (!confirm(`Burahin ang mga dagdag/bawas sa sahod ni ${r.employee.name}? (Babalik sa sahod ng attendance.)`)) return;
  try { await api.delete(`/payslips/${r.slip._id}`); await load(); } catch (e) { error.value = errMsg(e); }
}
const print = (r) => printPayslip(r.slip, { businessName: auth.businessName, employee: r.employee });

// ---------- Bayaran lahat ----------
const bulk = ref(false);
const bulkF = reactive({ source: "", method: "CASH" });
const bulkErr = ref("");
async function payAll() {
  bulkErr.value = "";
  if (!bulkF.source) { bulkErr.value = "Piliin kung saan galing ang pambayad: Kaha o Owner."; return; }
  busy.value = true;
  let ok = 0;
  try {
    for (const r of openRows.value) {
      await api.put("/salary", { day: day.value, employeeId: r.employee._id, pay: { source: bulkF.source, method: bulkF.method } });
      ok++;
    }
    bulk.value = false;
    notify(`Nabayaran ang ${ok} empleyado.`);
  } catch (e) { bulkErr.value = `${ok ? `${ok} ang nabayaran. ` : ""}${errMsg(e)}`; } finally { busy.value = false; await load(); }
}
const rateText = (e) => `${formatPeso(e.dailyRate)}/araw`;

// ---------- May payslip (periodic): sahod ng araw para sa buong labor cost ----------
const periodic = computed(() => data.value?.periodic || []);
const FREQ = { WEEKLY: "Weekly", SEMI_MONTHLY: "Kinsenas", MONTHLY: "Buwanan" };
const pRate = (e) => (e.rateType === "MONTHLY" ? `${formatPeso(e.monthlyRate)}/buwan` : `${formatPeso(e.dailyRate)}/araw`);
const pTotals = computed(() => {
  const t = { base: 0, ot: 0, pay: 0 };
  for (const r of periodic.value) if (r.attendance) { t.base += c(r.attendance.pay) - c(r.attendance.otPay); t.ot += c(r.attendance.otPay); t.pay += c(r.attendance.pay); }
  for (const k in t) t[k] /= 100;
  return t;
});
const labor = computed(() => data.value?.totals.labor || 0);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold text-primary mb-0"><i class="bi bi-table me-2"></i>Salary Table</h5>
        <small class="text-muted">Sahod ng araw — bayaran ang araw-araw, at tingnan ang labor cost ng lahat</small>
      </div>
      <div class="d-flex flex-wrap gap-2">
        <router-link to="/attendance" class="btn btn-outline-primary btn-sm"><i class="bi bi-person-check me-1"></i>Attendance</router-link>
        <router-link to="/loans" class="btn btn-outline-primary btn-sm"><i class="bi bi-cash-coin me-1"></i>Loans</router-link>
        <router-link to="/employees" class="btn btn-outline-secondary btn-sm"><i class="bi bi-people me-1"></i>Employees</router-link>
      </div>
    </div>

    <div class="d-flex flex-wrap align-items-center gap-2 mb-3">
      <div class="input-group input-group-sm" style="width: auto;">
        <button class="btn btn-outline-secondary" aria-label="Nakaraang araw" @click="day = addDays(day, -1)"><i class="bi bi-chevron-left"></i></button>
        <input v-model="day" type="date" :max="today" class="form-control" style="width: 150px;" aria-label="Petsa" />
        <button class="btn btn-outline-secondary" aria-label="Susunod na araw" :disabled="day >= today" @click="day = addDays(day, 1)"><i class="bi bi-chevron-right"></i></button>
      </div>
      <button class="btn btn-primary btn-sm" :disabled="loading" @click="load"><span v-if="loading" class="spinner-border spinner-border-sm me-1"></span><i v-else class="bi bi-arrow-clockwise me-1"></i>Refresh</button>
      <button class="btn btn-success btn-sm ms-auto fw-semibold" :disabled="!openRows.length" @click="bulk = true; bulkErr = ''"><i class="bi bi-cash-stack me-1"></i>Bayaran lahat ({{ openRows.length }})</button>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>

    <div v-if="data" class="row g-3 mb-3">
      <div class="col-12 col-md-3"><div class="card border-0 shadow-sm rounded-4 text-center p-3 h-100 border-start border-4 border-primary">
        <div class="text-muted small">Labor cost ng araw (lahat)</div><div class="fw-bold fs-5 text-primary">{{ formatPeso(labor) }}</div>
        <div class="text-muted" style="font-size: 0.7rem;">Araw-araw {{ formatPeso(Math.max(0, labor - pTotals.pay)) }} · May payslip {{ formatPeso(pTotals.pay) }}</div>
      </div></div>
      <div class="col-6 col-md-3"><div class="card border-0 shadow-sm rounded-4 text-center p-3 h-100"><div class="text-muted small">Net (araw-araw)</div><div class="fw-bold fs-5 text-dark">{{ formatPeso(totals.net) }}</div></div></div>
      <div class="col-6 col-md-3"><div class="card border-0 shadow-sm rounded-4 text-center p-3 h-100"><div class="text-muted small">Bayad na</div><div class="fw-bold fs-5 text-success">{{ formatPeso(paidTotal) }}</div></div></div>
      <div class="col-6 col-md-3"><div class="card border-0 shadow-sm rounded-4 text-center p-3 h-100"><div class="text-muted small">Hindi pa bayad</div><div class="fw-bold fs-5" :class="openRows.length ? 'text-warning-emphasis' : 'text-muted'">{{ openRows.length }} tao</div></div></div>
    </div>

    <div class="card shadow-sm border-0 rounded-4">
      <div class="card-header bg-white py-2 px-3 fw-semibold text-primary rounded-top-4"><i class="bi bi-calendar-day me-2"></i>Araw-araw ang bayad — {{ day }}</div>
      <div class="card-body p-0">
        <div v-if="loading && !data" class="text-center py-5"><span class="spinner-border text-primary"></span></div>
        <div v-else-if="!rows.length" class="text-center text-muted py-5 small">
          Walang empleyadong "Araw-araw" ang bayad. I-set sa <router-link to="/employees">Employees</router-link> → Edit → Paano binabayaran.
        </div>
        <div v-else class="table-responsive">
          <table class="table table-hover table-sm mb-0 small align-middle">
            <thead class="table-light">
              <tr>
                <th class="ps-3">Empleyado</th><th>Attendance</th><th class="text-end">Sahod</th><th class="text-end">OT</th>
                <th class="text-end text-success">Bonus</th><th class="text-end text-success">Allowance</th><th class="text-end text-success">Cash Adv.</th>
                <th class="text-end text-danger">SSS/PH/PI</th><th class="text-end text-danger">Bale/Iba</th><th class="text-end">Net</th><th>Status</th><th class="text-end pe-3"></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in rows" :key="r.employee._id">
                <td class="ps-3 text-nowrap"><router-link :to="`/employees/${r.employee._id}`" class="fw-semibold text-decoration-none">{{ r.employee.name }}</router-link><div class="text-muted" style="font-size: 0.7rem;">{{ rateText(r.employee) }}<template v-if="r.loans.length"> · bale {{ formatPeso(r.loans.reduce((s, l) => s + l.balance, 0)) }}</template></div></td>
                <td>
                  <span v-if="r.attendance" class="badge" :class="`text-bg-${STATUS[r.attendance.status][1]}`">{{ STATUS[r.attendance.status][0] }}{{ r.attendance.otHours ? ` ${r.attendance.otHours}h` : "" }}</span>
                  <router-link v-else to="/attendance" class="small">I-mark</router-link>
                </td>
                <template v-if="r.attendance && !r.attendance.lockedBy">
                  <td class="text-end">{{ formatPeso(view(r).base) }}</td>
                  <td class="text-end" :class="{ 'text-muted': !view(r).ot }">{{ view(r).ot ? formatPeso(view(r).ot) : "–" }}</td>
                  <td class="text-end" :class="{ 'text-muted': !view(r).bonus }">{{ view(r).bonus ? formatPeso(view(r).bonus) : "–" }}</td>
                  <td class="text-end" :class="{ 'text-muted': !view(r).allowance }">{{ view(r).allowance ? formatPeso(view(r).allowance) : "–" }}</td>
                  <td class="text-end" :class="{ 'text-muted': !view(r).ca }">{{ view(r).ca ? formatPeso(view(r).ca) : "–" }}</td>
                  <td class="text-end" :class="view(r).gov ? 'text-danger' : 'text-muted'">{{ view(r).gov ? `−${formatPeso(view(r).gov)}` : "–" }}</td>
                  <td class="text-end" :class="view(r).loan ? 'text-danger' : 'text-muted'">{{ view(r).loan ? `−${formatPeso(view(r).loan)}` : "–" }}</td>
                  <td class="text-end fw-bold">{{ formatPeso(view(r).net) }}</td>
                </template>
                <td v-else colspan="8" class="text-muted small">{{ r.attendance ? "Kasama na sa isang payslip" : "Walang attendance sa araw na ito" }}</td>
                <td>
                  <span v-if="state(r) === 'paid'" class="badge text-bg-success">Bayad · {{ r.slip.source === "KAHA" ? "Kaha" : "Owner" }}</span>
                  <span v-else-if="state(r) === 'open'" class="badge text-bg-warning">Hindi pa bayad</span>
                </td>
                <td class="text-end pe-3 text-nowrap">
                  <template v-if="state(r) === 'open'">
                    <button class="btn btn-sm btn-success me-1" title="I-edit / Bayaran" @click="openEdit(r)"><i class="bi bi-cash me-1"></i>Bayaran</button>
                    <button v-if="r.slip" class="btn btn-sm btn-outline-secondary" title="Burahin ang dagdag/bawas" @click="reset(r)"><i class="bi bi-arrow-counterclockwise"></i></button>
                  </template>
                  <template v-else-if="state(r) === 'paid'">
                    <button class="btn btn-sm btn-outline-secondary me-1" title="Print" @click="print(r)"><i class="bi bi-printer"></i></button>
                    <button class="btn btn-sm btn-outline-warning" title="Ibalik sa hindi pa bayad" @click="unpay(r)"><i class="bi bi-arrow-counterclockwise"></i></button>
                  </template>
                </td>
              </tr>
            </tbody>
            <tfoot class="fw-bold">
              <tr class="table-primary">
                <td class="ps-3" colspan="2">TOTAL</td>
                <td class="text-end">{{ formatPeso(totals.base) }}</td><td class="text-end">{{ formatPeso(totals.ot) }}</td>
                <td class="text-end">{{ formatPeso(totals.bonus) }}</td><td class="text-end">{{ formatPeso(totals.allowance) }}</td><td class="text-end">{{ formatPeso(totals.ca) }}</td>
                <td class="text-end">{{ totals.gov ? `−${formatPeso(totals.gov)}` : "" }}</td><td class="text-end">{{ totals.loan ? `−${formatPeso(totals.loan)}` : "" }}</td>
                <td class="text-end">{{ formatPeso(totals.net) }}</td><td colspan="2"></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
    <!-- May payslip (periodic): read-only, babayaran sa payslip -->
    <div class="card shadow-sm border-0 rounded-4 mt-3">
      <div class="card-header bg-white py-2 px-3 fw-semibold text-secondary rounded-top-4 d-flex flex-wrap align-items-center gap-2">
        <span><i class="bi bi-receipt me-2"></i>May payslip — sahod sa araw na ito</span>
        <small class="text-muted fw-normal">(babayaran sa payslip; para makita ang labor cost)</small>
      </div>
      <div class="card-body p-0">
        <div v-if="!periodic.length" class="text-center text-muted py-4 small">Walang empleyadong may payslip.</div>
        <div v-else class="table-responsive">
          <table class="table table-hover table-sm mb-0 small align-middle">
            <thead class="table-light">
              <tr><th class="ps-3">Empleyado</th><th>Cutoff</th><th>Attendance</th><th class="text-end">Sahod</th><th class="text-end">OT</th><th class="text-end">Kabuuan</th><th class="pe-3">Payslip</th></tr>
            </thead>
            <tbody>
              <tr v-for="r in periodic" :key="r.employee._id">
                <td class="ps-3 text-nowrap"><router-link :to="`/employees/${r.employee._id}`" class="fw-semibold text-decoration-none">{{ r.employee.name }}</router-link><div class="text-muted" style="font-size: 0.7rem;">{{ pRate(r.employee) }}</div></td>
                <td class="text-nowrap">{{ FREQ[r.employee.payFrequency] || "—" }}</td>
                <td>
                  <span v-if="r.attendance" class="badge" :class="`text-bg-${STATUS[r.attendance.status][1]}`">{{ STATUS[r.attendance.status][0] }}{{ r.attendance.otHours ? ` ${r.attendance.otHours}h` : "" }}</span>
                  <router-link v-else to="/attendance" class="small">I-mark</router-link>
                </td>
                <template v-if="r.attendance">
                  <td class="text-end">{{ formatPeso(r.attendance.pay - r.attendance.otPay) }}</td>
                  <td class="text-end" :class="{ 'text-muted': !r.attendance.otPay }">{{ r.attendance.otPay ? formatPeso(r.attendance.otPay) : "–" }}</td>
                  <td class="text-end fw-bold">{{ formatPeso(r.attendance.pay) }}</td>
                </template>
                <td v-else colspan="3" class="text-muted small">Walang attendance</td>
                <td class="pe-3 text-nowrap">
                  <router-link v-if="r.payslip" :to="`/employees/${r.employee._id}`" class="badge text-decoration-none" :class="r.payslip.paid ? 'text-bg-success' : 'text-bg-secondary'">{{ r.payslip.paid ? "Bayad" : "Nasa payslip" }} · {{ r.payslip.from }}–{{ r.payslip.to }}</router-link>
                  <span v-else-if="r.attendance" class="text-muted">Wala pang payslip</span>
                </td>
              </tr>
            </tbody>
            <tfoot class="fw-bold">
              <tr class="table-secondary">
                <td class="ps-3" colspan="3">TOTAL</td>
                <td class="text-end">{{ formatPeso(pTotals.base) }}</td><td class="text-end">{{ formatPeso(pTotals.ot) }}</td><td class="text-end">{{ formatPeso(pTotals.pay) }}</td><td></td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
    </div>
    <p class="small text-muted mt-2 mb-0">Ang Labor cost ng araw ay kapareho ng nasa Reports: lahat ng sahod sa attendance + bonus/allowance. Ang Cash Advance ay idinadagdag sa iniabot na pera ngayon at itatala bilang bale sa <router-link to="/loans">Loans</router-link> (babayaran kapag handa na ang empleyado — cash o kaltas sa sahod). Optional ang SSS, PhilHealth at Pag-IBIG.</p>

    <!-- Edit / Bayaran -->
    <AppModal v-if="editing" :title="`Sahod ni ${editing.employee.name} · ${day}`" icon="bi-cash" @close="editing = null">
      <div v-if="edErr" class="alert alert-danger py-2 small">{{ edErr }}</div>
      <div class="d-flex justify-content-between small mb-2 p-2 rounded bg-light">
        <span>Sahod ({{ STATUS[editing.attendance.status][0] }})<template v-if="editing.attendance.otPay"> kasama OT {{ formatPeso(editing.attendance.otPay) }}</template></span>
        <strong>{{ formatPeso(editing.attendance.pay) }}</strong>
      </div>
      <div class="row g-2 small">
        <div class="col-12 fw-semibold text-success">Dagdag</div>
        <div class="col-4"><label class="form-label small" for="sBonus">Bonus</label><input id="sBonus" v-model="f.bonus" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-4"><label class="form-label small" for="sAllow">Allowance</label><input id="sAllow" v-model="f.otherAllowance" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-4"><label class="form-label small" for="sCa">Cash Advance</label><input id="sCa" v-model="f.cashAdvance" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div v-if="Number(f.cashAdvance) > 0" class="col-12 form-text mt-0">Magiging bale na {{ formatPeso(f.cashAdvance) }} sa Loans page pagkabayad.</div>
        <div class="col-12 fw-semibold text-danger mt-2 d-flex align-items-center">Bawas <span class="text-muted fw-normal ms-1">(optional)</span>
          <button v-if="hasDefaults" type="button" class="btn btn-link btn-sm p-0 ms-auto" @click="useDefaults">Gamitin ang default</button>
        </div>
        <div class="col-4"><label class="form-label small" for="sSss">SSS</label><input id="sSss" v-model="f.sss" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-4"><label class="form-label small" for="sPh">PhilHealth</label><input id="sPh" v-model="f.philhealth" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-4"><label class="form-label small" for="sPi">Pag-IBIG</label><input id="sPi" v-model="f.pagibig" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-8">
          <label class="form-label small" for="sLoan">Kaltas sa bale</label>
          <select id="sLoan" v-model="f.loan" class="form-select form-select-sm" :disabled="!editing.loans.length">
            <option value="">{{ editing.loans.length ? "— Wala —" : "Walang aktibong bale" }}</option>
            <option v-for="l in editing.loans" :key="l._id" :value="l._id">{{ l.kind === "CASH_ADVANCE" ? "Cash adv." : "Bale" }} {{ l.day }} · balanse {{ formatPeso(l.balance) }}</option>
          </select>
        </div>
        <div class="col-4"><label class="form-label small" for="sLd">Halaga</label><input id="sLd" v-model="f.loanDeduction" type="number" min="0" step="0.01" :max="selLoan?.balance" class="form-control form-control-sm" :disabled="!f.loan" /></div>
        <div class="col-4"><label class="form-label small" for="sOd">Iba pang bawas</label><input id="sOd" v-model="f.otherDeduction" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-8"><label class="form-label small" for="sOdr">Dahilan</label><input id="sOdr" v-model="f.otherDeductionRemarks" maxlength="120" class="form-control form-control-sm" placeholder="hal. kulang sa kaha" /></div>
      </div>
      <div class="d-flex justify-content-between align-items-center mt-3 p-2 rounded bg-light">
        <span class="fw-semibold">Net na iaabot</span><span class="fs-5 fw-bold" :class="preview < 0 ? 'text-danger' : 'text-success'">{{ formatPeso(preview) }}</span>
      </div>
      <div class="mt-3">
        <label class="form-label small fw-semibold d-block">Saan galing ang pambayad?</label>
        <div class="btn-group btn-group-sm" role="group" aria-label="Galing">
          <button v-for="s in SOURCES" :key="s[0]" type="button" class="btn" :class="f.source === s[0] ? 'btn-dark' : 'btn-outline-dark'" @click="f.source = s[0]">{{ s[1] }}</button>
        </div>
        <select v-if="f.source === 'KAHA'" v-model="f.method" class="form-select form-select-sm d-inline-block ms-2" style="width: 100px;" aria-label="Paraan"><option v-for="m in METHODS" :key="m[0]" :value="m[0]">{{ m[1] }}</option></select>
        <div class="form-text">{{ f.source === "KAHA" ? "Ibabawas sa Cash sa kaha." : f.source === "OWNER" ? "Sariling pera ng may-ari — hindi apektado ang kaha." : "Kailangan lang kapag babayaran na." }}</div>
      </div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="editing = null">Cancel</button>
        <button class="btn btn-outline-primary btn-sm" :disabled="busy || preview < 0" @click="save(false)">I-save lang</button>
        <button class="btn btn-success btn-sm fw-semibold" :disabled="busy || preview < 0" @click="save(true)"><span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>Bayaran</button>
      </template>
    </AppModal>

    <!-- Bayaran lahat -->
    <AppModal v-if="bulk" :title="`Bayaran lahat (${openRows.length})`" icon="bi-cash-stack" @close="bulk = false">
      <div v-if="bulkErr" class="alert alert-danger py-2 small">{{ bulkErr }}</div>
      <p class="small">Babayaran ang lahat ng hindi pa bayad sa {{ day }} gamit ang kasalukuyang halaga (kasama ang naka-save na dagdag/bawas). Kabuuan: <strong>{{ formatPeso(openRows.reduce((s, r) => s + c(view(r).net), 0) / 100) }}</strong></p>
      <label class="form-label small fw-semibold d-block">Saan galing ang pambayad? *</label>
      <div class="btn-group btn-group-sm" role="group" aria-label="Galing">
        <button v-for="s in SOURCES" :key="s[0]" type="button" class="btn" :class="bulkF.source === s[0] ? 'btn-dark' : 'btn-outline-dark'" @click="bulkF.source = s[0]">{{ s[1] }}</button>
      </div>
      <select v-if="bulkF.source === 'KAHA'" v-model="bulkF.method" class="form-select form-select-sm d-inline-block ms-2" style="width: 100px;" aria-label="Paraan"><option v-for="m in METHODS" :key="m[0]" :value="m[0]">{{ m[1] }}</option></select>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="bulk = false">Cancel</button>
        <button class="btn btn-success btn-sm fw-semibold" :disabled="busy" @click="payAll"><span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>Bayaran lahat</button>
      </template>
    </AppModal>
  </div>
</template>
