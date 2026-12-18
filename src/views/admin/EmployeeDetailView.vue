<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";
import { printPayslip } from "../../utils/payslipPrint.js";

// ============================================================================
// Empleyado: Attendance · Payslips · Bale (gaya ng WRS employee-attendance /
// employee-payslips / employee-loans, pinagsama sa iisang page na may tabs).
// ============================================================================

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const id = route.params.id;
const today = businessDay();
const tab = ref(["attendance", "payslips", "loans"].includes(route.query.tab) ? route.query.tab : "attendance");
watch(tab, (t) => router.replace({ query: { tab: t } }));
const employee = ref(null);
const error = ref("");
const flash = ref("");
const notify = (m) => { flash.value = m; setTimeout(() => { if (flash.value === m) flash.value = ""; }, 4000); };
const SOURCES = [["OWNER", "Owner"], ["KAHA", "Kaha"]];
const METHODS = [["CASH", "Cash"], ["GCASH", "GCash"], ["BANK", "Bank"]];
const STATUS = { PRESENT: ["Present", "success"], LATE: ["Late", "warning"], HALFDAY: ["Half day", "info"], OT: ["OT", "primary"], ABSENT: ["Absent", "danger"], RESTDAY: ["Rest day", "secondary"] };

// ---------------- Attendance ----------------
const month = ref(today.slice(0, 7));
const att = ref(null);
async function loadAtt() {
  try {
    const d = (await api.get(`/employees/${id}/attendance`, { params: { month: month.value } })).data;
    att.value = d;
    employee.value = d.employee;
  } catch (e) { error.value = errMsg(e); }
}
watch(month, loadAtt);

// ---------------- Payslips ----------------
const ps = ref({ rows: [], unbilled: { count: 0 } });
const newPs = reactive({ from: "", to: "" });
async function loadPs() {
  try {
    ps.value = (await api.get(`/employees/${id}/payslips`)).data;
    employee.value = ps.value.employee;
    newPs.from = ps.value.unbilled.from || today;
    newPs.to = ps.value.unbilled.to || today;
  } catch (e) { error.value = errMsg(e); }
}
async function createPs() {
  error.value = "";
  try {
    const p = (await api.post("/payslips", { employeeId: id, from: newPs.from, to: newPs.to })).data;
    notify("Nagawa ang payslip. I-review ang adjustments at deductions.");
    await loadPs();
    openEditor(p);
  } catch (e) { error.value = errMsg(e); }
}
// Editor
const editing = ref(null);
const edErr = ref("");
const edBusy = ref(false);
function openEditor(p) {
  editing.value = JSON.parse(JSON.stringify(p));
  editing.value.loan = editing.value.loan || "";
  edErr.value = "";
  if (!loans.value.rows.length) loadLoans();
}
const c = (v) => Math.round(Number(v || 0) * 100);
const preview = computed(() => {
  const p = editing.value;
  if (!p) return 0;
  const base = p.entries.reduce((s, e) => s + c(e.basePay) + c(e.adjustment), 0);
  return (base + c(p.mealAllowance) + c(p.otherAllowance) + c(p.bonus) + c(p.cashAdvance) - c(p.sss) - c(p.philhealth) - c(p.pagibig) - c(p.loanDeduction) - c(p.otherDeduction)) / 100;
});
const activeLoans = computed(() => loans.value.rows.filter((l) => l.status === "ACTIVE" || l._id === editing.value?.loan));
async function saveEditor() {
  edErr.value = "";
  edBusy.value = true;
  const p = editing.value;
  try {
    await api.put(`/payslips/${p._id}`, {
      entries: p.entries.map((e) => ({ day: e.day, adjustment: Number(e.adjustment) || 0, remarks: e.remarks })),
      mealAllowance: p.mealAllowance, otherAllowance: p.otherAllowance, otherAllowanceRemarks: p.otherAllowanceRemarks,
      bonus: p.bonus || 0, bonusRemarks: p.bonusRemarks || "", cashAdvance: p.cashAdvance || 0,
      sss: p.sss, philhealth: p.philhealth, pagibig: p.pagibig, otherDeduction: p.otherDeduction, otherDeductionRemarks: p.otherDeductionRemarks,
      loan: p.loan || null, loanDeduction: p.loan ? p.loanDeduction : 0,
    });
    editing.value = null;
    notify("Na-save ang payslip.");
    await loadPs();
  } catch (e) { edErr.value = errMsg(e); } finally { edBusy.value = false; }
}
async function togglePublish(p) {
  try { await api.patch(`/payslips/${p._id}/publish`); await loadPs(); } catch (e) { error.value = errMsg(e); }
}
const paying = ref(null);
const payForm = reactive({ paidDay: today, source: "", method: "CASH" });
const payErr = ref("");
function openPay(p) { paying.value = p; Object.assign(payForm, { paidDay: today, source: "", method: "CASH" }); payErr.value = ""; }
async function confirmPay() {
  payErr.value = "";
  if (!payForm.source) { payErr.value = "Piliin kung Owner o Kaha."; return; }
  try {
    await api.patch(`/payslips/${paying.value._id}/paid`, { paid: true, ...payForm });
    paying.value = null;
    notify("Bayad na ang payslip.");
    await Promise.all([loadPs(), loadLoans()]);
  } catch (e) { payErr.value = errMsg(e); }
}
async function unpay(p) {
  if (!confirm("Ibalik sa 'Hindi pa bayad'? (Ibabalik din sa kaha at sa bale ang kaltas.)")) return;
  try { await api.patch(`/payslips/${p._id}/paid`, { paid: false }); await Promise.all([loadPs(), loadLoans()]); } catch (e) { error.value = errMsg(e); }
}
async function removePs(p) {
  if (!confirm(`I-delete ang payslip ${p.from} – ${p.to}? Mabubuksan ulit ang attendance ng mga araw na iyan.`)) return;
  try { await api.delete(`/payslips/${p._id}`); await loadPs(); } catch (e) { error.value = errMsg(e); }
}
const FREQ = { WEEKLY: "Lingguhan", SEMI_MONTHLY: "Kinsenas", MONTHLY: "Buwanan" };
const payInfo = computed(() => {
  const e = employee.value;
  if (!e) return "";
  const rate = e.rateType === "MONTHLY" ? `Monthly rate ${formatPeso(e.monthlyRate)}` : `Daily rate ${formatPeso(e.dailyRate)}`;
  return `${e.payType === "DAILY" ? "Araw-araw ang bayad" : `${FREQ[e.payFrequency] || "May payslip"} (payslip)`} · ${rate} · OT ×${e.otRate}`;
});
const print = (p) => printPayslip(p, { businessName: auth.businessName, employee: employee.value || {} });

// ---------------- Bale ----------------
const loans = ref({ rows: [], balance: 0 });
const newLoan = reactive({ kind: "LOAN", amount: "", day: today, source: "", method: "CASH", remarks: "" });
const loanPay = reactive({}); // loanId → { amount, via, method }
async function loadLoans() {
  try {
    loans.value = (await api.get(`/employees/${id}/loans`)).data;
    employee.value = loans.value.employee;
    for (const l of loans.value.rows) if (!loanPay[l._id]) loanPay[l._id] = { amount: "", via: "", method: "CASH" };
  } catch (e) { error.value = errMsg(e); }
}
async function createLoan() {
  error.value = "";
  if (!(Number(newLoan.amount) > 0)) { error.value = "Ilagay ang halaga ng bale."; return; }
  if (!newLoan.source) { error.value = "Piliin kung saan galing ang bale: Owner o Kaha."; return; }
  try {
    await api.post(`/employees/${id}/loans`, { ...newLoan, amount: Number(newLoan.amount) });
    Object.assign(newLoan, { kind: "LOAN", amount: "", day: today, source: "", method: "CASH", remarks: "" });
    notify("Naitala ang bale.");
    await loadLoans();
  } catch (e) { error.value = errMsg(e); }
}
async function addPay(l) {
  error.value = "";
  const f = loanPay[l._id];
  if (!(Number(f.amount) > 0) || !f.via) { error.value = "Ilagay ang bayad at kung saan napunta (Kaha o Owner)."; return; }
  try {
    await api.post(`/loans/${l._id}/payments`, { amount: Number(f.amount), via: f.via, method: f.method });
    loanPay[l._id] = { amount: "", via: "", method: "CASH" };
    await loadLoans();
  } catch (e) { error.value = errMsg(e); }
}
async function removePay(l, p) {
  if (!confirm(`I-delete ang bayad na ${formatPeso(p.amount)}?`)) return;
  try { await api.delete(`/loans/${l._id}/payments/${p._id}`); await loadLoans(); } catch (e) { error.value = errMsg(e); }
}
async function removeLoan(l) {
  if (!confirm(`I-delete ang bale na ${formatPeso(l.amount)}?`)) return;
  try { await api.delete(`/loans/${l._id}`); await loadLoans(); } catch (e) { error.value = errMsg(e); }
}

onMounted(() => { loadAtt(); loadPs(); loadLoans(); });
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <router-link to="/employees" class="small text-decoration-none"><i class="bi bi-arrow-left me-1"></i>Employees</router-link>
        <h5 class="fw-bold text-primary mb-0 mt-1"><i class="bi bi-person-vcard me-2"></i>{{ employee?.name || "…" }}</h5>
        <small class="text-muted">{{ employee?.position }}<template v-if="employee?.position"> · </template>{{ payInfo }}</small>
      </div>
    </div>
    <div v-if="employee?.payType === 'DAILY'" class="alert alert-info py-2 small"><i class="bi bi-info-circle me-1"></i>Araw-araw ang bayad nito — bayaran sa <router-link to="/salary">Salary Table</router-link>. Lalabas din dito ang bawat araw na sahod.</div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>

    <ul class="nav nav-tabs mb-3">
      <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'attendance' }" @click="tab = 'attendance'"><i class="bi bi-calendar-check me-1"></i>Attendance</button></li>
      <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'payslips' }" @click="tab = 'payslips'"><i class="bi bi-receipt me-1"></i>Payslips</button></li>
      <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'loans' }" @click="tab = 'loans'"><i class="bi bi-cash-coin me-1"></i>Bale <span v-if="loans.balance" class="badge text-bg-danger">{{ formatPeso(loans.balance) }}</span></button></li>
    </ul>

    <!-- ATTENDANCE -->
    <div v-if="tab === 'attendance'" class="card shadow-sm border-0 rounded-4">
      <div class="card-header bg-white d-flex flex-wrap justify-content-between align-items-center gap-2">
        <input v-model="month" type="month" class="form-control form-control-sm" style="width: 170px;" aria-label="Buwan" />
        <div v-if="att" class="small d-flex flex-wrap gap-2">
          <span class="badge text-bg-success">Present {{ att.summary.present }}</span><span class="badge text-bg-warning">Late {{ att.summary.late }}</span>
          <span class="badge text-bg-info">Half {{ att.summary.halfday }}</span><span class="badge text-bg-primary">OT {{ att.summary.ot }} ({{ att.summary.otHours }}h)</span>
          <span class="badge text-bg-danger">Absent {{ att.summary.absent }}</span><span class="badge text-bg-secondary">Rest {{ att.summary.restday }}</span>
          <strong>Sahod: {{ formatPeso(att.summary.pay) }}</strong>
        </div>
      </div>
      <div class="card-body p-0">
        <div v-if="!att?.rows.length" class="text-center text-muted py-4 small">Walang attendance sa buwang ito. <router-link to="/attendance">Mag-mark dito.</router-link></div>
        <div v-else class="table-responsive">
          <table class="table table-sm table-hover mb-0 small align-middle">
            <thead class="table-light"><tr><th class="ps-3">Petsa</th><th>Status</th><th>Time in</th><th class="text-center">OT</th><th class="text-end">Sahod</th><th class="text-center">Payslip</th><th>Marked by</th></tr></thead>
            <tbody>
              <tr v-for="a in att.rows" :key="a._id">
                <td class="ps-3">{{ a.day }}</td>
                <td><span class="badge" :class="`text-bg-${STATUS[a.status][1]}`">{{ STATUS[a.status][0] }}</span></td>
                <td>{{ a.timeIn }}</td><td class="text-center">{{ a.otHours || "" }}</td>
                <td class="text-end">{{ formatPeso(a.pay) }}</td>
                <td class="text-center"><i v-if="a.payslip" class="bi bi-lock-fill text-muted" title="Kasama na sa payslip"></i></td>
                <td class="text-muted">{{ a.markedByName }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- PAYSLIPS -->
    <template v-if="tab === 'payslips'">
      <div class="card shadow-sm border-0 rounded-4 mb-3">
        <div class="card-header bg-primary text-white rounded-top-4 py-2"><i class="bi bi-plus-circle me-2"></i>Gumawa ng Payslip</div>
        <div class="card-body">
          <p class="small mb-2" :class="ps.unbilled.count ? '' : 'text-muted'">
            <template v-if="ps.unbilled.count">May <strong>{{ ps.unbilled.count }}</strong> araw na wala pang payslip ({{ ps.unbilled.from }} – {{ ps.unbilled.to }}) · {{ formatPeso(ps.unbilled.pay) }}</template>
            <template v-else>Lahat ng attendance ay may payslip na.</template>
          </p>
          <div class="d-flex flex-wrap gap-2 align-items-end">
            <div><label class="form-label small fw-semibold" for="psFrom">From</label><input id="psFrom" v-model="newPs.from" type="date" :max="today" class="form-control form-control-sm" /></div>
            <div><label class="form-label small fw-semibold" for="psTo">To</label><input id="psTo" v-model="newPs.to" type="date" :max="today" class="form-control form-control-sm" /></div>
            <button class="btn btn-primary btn-sm" :disabled="!ps.unbilled.count" @click="createPs"><i class="bi bi-receipt me-1"></i>Generate</button>
          </div>
        </div>
      </div>
      <div class="card shadow-sm border-0 rounded-4">
        <div class="card-body p-0">
          <div v-if="!ps.rows.length" class="text-center text-muted py-4 small">Wala pang payslip.</div>
          <div v-else class="table-responsive">
            <table class="table table-sm table-hover mb-0 small align-middle">
              <thead class="table-light"><tr><th class="ps-3">Period</th><th class="text-center">Araw</th><th class="text-end">Base</th><th class="text-end">Deductions</th><th class="text-end">Net pay</th><th>Status</th><th class="text-end pe-3"></th></tr></thead>
              <tbody>
                <tr v-for="p in ps.rows" :key="p._id">
                  <td class="ps-3 fw-semibold text-nowrap">{{ p.kind === "DAILY" ? p.from : `${p.from} – ${p.to}` }} <span v-if="p.kind === 'DAILY'" class="badge text-bg-primary fw-normal">Sahod</span></td>
                  <td class="text-center">{{ p.entries.length }}</td>
                  <td class="text-end">{{ formatPeso(p.totalBasePay + p.totalAdjustments + p.totalAllowances) }}</td>
                  <td class="text-end text-danger">{{ p.totalDeductions ? `−${formatPeso(p.totalDeductions)}` : "" }}</td>
                  <td class="text-end fw-bold">{{ formatPeso(p.netPay) }}</td>
                  <td>
                    <span class="badge me-1" :class="p.paid ? 'text-bg-success' : 'text-bg-warning'">{{ p.paid ? `Bayad ${p.paidDay}` : "Hindi pa bayad" }}</span>
                    <span v-if="p.paid" class="badge text-bg-light border me-1">{{ p.source === "KAHA" ? "Kaha" : "Owner" }}</span>
                    <span class="badge" :class="p.published ? 'text-bg-info' : 'text-bg-light border'">{{ p.published ? "Published" : "Draft" }}</span>
                  </td>
                  <td class="text-end pe-3 text-nowrap">
                    <button v-if="!p.paid" class="btn btn-sm btn-outline-primary me-1" title="Edit" @click="openEditor(p)"><i class="bi bi-pencil"></i></button>
                    <button class="btn btn-sm me-1" :class="p.published ? 'btn-info' : 'btn-outline-info'" :title="p.published ? 'Itago sa empleyado' : 'Ipakita sa empleyado'" @click="togglePublish(p)"><i class="bi bi-send"></i></button>
                    <button v-if="!p.paid" class="btn btn-sm btn-success me-1" title="Mark as paid" @click="openPay(p)"><i class="bi bi-cash"></i></button>
                    <button v-else class="btn btn-sm btn-outline-warning me-1" title="Ibalik sa hindi pa bayad" @click="unpay(p)"><i class="bi bi-arrow-counterclockwise"></i></button>
                    <button class="btn btn-sm btn-outline-secondary me-1" title="Print" @click="print(p)"><i class="bi bi-printer"></i></button>
                    <button v-if="!p.paid" class="btn btn-sm btn-outline-danger" title="Delete" @click="removePs(p)"><i class="bi bi-trash"></i></button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </template>

    <!-- BALE -->
    <template v-if="tab === 'loans'">
      <div class="card shadow-sm border-0 rounded-4 mb-3">
        <div class="card-header bg-primary text-white rounded-top-4 py-2 d-flex justify-content-between align-items-center"><span><i class="bi bi-plus-circle me-2"></i>Bagong Bale / Cash Advance</span><router-link :to="`/loans?employee=${id}`" class="btn btn-light btn-sm py-0">Loans page <i class="bi bi-box-arrow-up-right"></i></router-link></div>
        <div class="card-body">
          <div class="row g-2 align-items-end">
            <div class="col-12 col-md-12">
              <div class="btn-group btn-group-sm" role="group" aria-label="Uri">
                <button type="button" class="btn" :class="newLoan.kind === 'LOAN' ? 'btn-primary' : 'btn-outline-primary'" @click="newLoan.kind = 'LOAN'">Bale / Loan</button>
                <button type="button" class="btn" :class="newLoan.kind === 'CASH_ADVANCE' ? 'btn-primary' : 'btn-outline-primary'" @click="newLoan.kind = 'CASH_ADVANCE'">Cash Advance</button>
              </div>
            </div>
            <div class="col-6 col-md-2"><label class="form-label small fw-semibold" for="lAmt">Halaga *</label><input id="lAmt" v-model="newLoan.amount" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
            <div class="col-6 col-md-2"><label class="form-label small fw-semibold" for="lDay">Petsa</label><input id="lDay" v-model="newLoan.day" type="date" :max="today" class="form-control form-control-sm" /></div>
            <div class="col-12 col-md-4">
              <label class="form-label small fw-semibold d-block">Saan galing? *</label>
              <div class="btn-group btn-group-sm" role="group" aria-label="Galing">
                <button v-for="s in SOURCES" :key="s[0]" type="button" class="btn" :class="newLoan.source === s[0] ? 'btn-dark' : 'btn-outline-dark'" @click="newLoan.source = s[0]">{{ s[1] }}</button>
              </div>
              <select v-if="newLoan.source === 'KAHA'" v-model="newLoan.method" class="form-select form-select-sm d-inline-block ms-2" style="width: 100px;" aria-label="Paraan"><option v-for="m in METHODS" :key="m[0]" :value="m[0]">{{ m[1] }}</option></select>
            </div>
            <div class="col-12 col-md-3"><label class="form-label small fw-semibold" for="lRem">Remarks</label><input id="lRem" v-model="newLoan.remarks" maxlength="200" class="form-control form-control-sm" /></div>
            <div class="col-12 col-md-1"><button class="btn btn-primary btn-sm w-100" @click="createLoan">Save</button></div>
          </div>
          <small class="text-muted d-block mt-2">Ang bale ay pautang — hindi ito gastos sa Net kita. Kapag galing sa Kaha, ibabawas sa Cash sa kaha.</small>
        </div>
      </div>
      <div v-if="!loans.rows.length" class="text-center text-muted py-4 small">Walang bale.</div>
      <div v-for="l in loans.rows" :key="l._id" class="card shadow-sm border-0 rounded-4 mb-3">
        <div class="card-header bg-white d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div>
            <span class="badge me-1" :class="l.kind === 'CASH_ADVANCE' ? 'text-bg-info' : 'text-bg-primary'">{{ l.kind === "CASH_ADVANCE" ? "Cash Advance" : "Bale" }}</span><span class="fw-semibold">{{ formatPeso(l.amount) }}</span> <span class="text-muted small">· {{ l.day }} · {{ l.source === "KAHA" ? "Kaha" : "Owner" }} {{ l.remarks ? `· ${l.remarks}` : "" }}</span>
          </div>
          <div class="d-flex align-items-center gap-2">
            <span class="badge" :class="l.status === 'SETTLED' ? 'text-bg-success' : 'text-bg-danger'">{{ l.status === "SETTLED" ? "Bayad na" : `Balanse ${formatPeso(l.balance)}` }}</span>
            <button v-if="!l.payments.length && !l.fromPayslip" class="btn btn-sm btn-outline-danger" title="Delete" @click="removeLoan(l)"><i class="bi bi-trash"></i></button>
          </div>
        </div>
        <div class="card-body p-0">
          <table v-if="l.payments.length" class="table table-sm mb-0 small">
            <tbody>
              <tr v-for="p in l.payments" :key="p._id">
                <td class="ps-3">{{ p.day }}</td><td>{{ formatPeso(p.amount) }}</td>
                <td><span class="badge text-bg-light border">{{ p.via === "PAYSLIP" ? "Kinaltas sa sahod" : p.via === "KAHA" ? "Ibinalik sa kaha" : "Ibinigay sa owner" }}</span></td>
                <td class="text-muted">{{ p.remarks }}</td>
                <td class="text-end pe-3"><button v-if="p.via !== 'PAYSLIP'" class="btn btn-sm btn-link text-danger p-0" title="Delete" @click="removePay(l, p)"><i class="bi bi-x-circle"></i></button></td>
              </tr>
            </tbody>
          </table>
          <div v-if="l.status === 'ACTIVE' && loanPay[l._id]" class="d-flex flex-wrap gap-2 align-items-center p-3 border-top">
            <input v-model="loanPay[l._id].amount" type="number" min="0" step="0.01" class="form-control form-control-sm" style="width: 120px;" placeholder="Bayad" aria-label="Bayad sa bale" />
            <select v-model="loanPay[l._id].via" class="form-select form-select-sm" style="width: 170px;" aria-label="Saan napunta"><option value="">Saan napunta?</option><option value="KAHA">Ibinalik sa kaha</option><option value="OWNER">Ibinigay sa owner</option></select>
            <button class="btn btn-sm btn-outline-success" @click="addPay(l)"><i class="bi bi-plus-lg me-1"></i>Bayad</button>
            <small class="text-muted">o ikaltas sa sahod (Salary Table o Edit ng payslip)</small>
          </div>
        </div>
      </div>
    </template>

    <!-- Payslip editor -->
    <AppModal v-if="editing" :title="`Payslip ${editing.from} – ${editing.to}`" icon="bi-receipt" size="modal-lg" @close="editing = null">
      <div v-if="edErr" class="alert alert-danger py-2 small">{{ edErr }}</div>
      <div class="table-responsive mb-3" style="max-height: 280px;">
        <table class="table table-sm small align-middle mb-0">
          <thead class="table-light"><tr><th>Petsa</th><th>Status</th><th class="text-end">Sahod</th><th style="width: 110px;">Adjustment</th><th>Remarks</th></tr></thead>
          <tbody>
            <tr v-for="e in editing.entries" :key="e.day">
              <td>{{ e.day }}</td><td>{{ STATUS[e.status]?.[0] }}{{ e.otHours ? ` (${e.otHours}h)` : "" }}</td><td class="text-end">{{ formatPeso(e.basePay) }}<div v-if="e.otPay" class="text-muted" style="font-size: 0.7rem;">OT {{ formatPeso(e.otPay) }}</div></td>
              <td><input v-model="e.adjustment" type="number" step="0.01" class="form-control form-control-sm" :aria-label="`Adjustment ${e.day}`" /></td>
              <td><input v-model="e.remarks" maxlength="120" class="form-control form-control-sm" :aria-label="`Remarks ${e.day}`" /></td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="row g-2 small">
        <div class="col-12 fw-semibold text-success">Allowances</div>
        <div class="col-6 col-md-3"><label class="form-label small" for="pMeal">Meal</label><input id="pMeal" v-model="editing.mealAllowance" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-6 col-md-3"><label class="form-label small" for="pOA">Other</label><input id="pOA" v-model="editing.otherAllowance" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-12 col-md-6"><label class="form-label small" for="pOAR">Other allowance remarks</label><input id="pOAR" v-model="editing.otherAllowanceRemarks" maxlength="120" class="form-control form-control-sm" /></div>
        <div class="col-6 col-md-3"><label class="form-label small" for="pBonus">Bonus</label><input id="pBonus" v-model="editing.bonus" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-6 col-md-3"><label class="form-label small" for="pCa">Cash Advance</label><input id="pCa" v-model="editing.cashAdvance" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-12 col-md-6"><label class="form-label small" for="pBR">Bonus remarks</label><input id="pBR" v-model="editing.bonusRemarks" maxlength="120" class="form-control form-control-sm" /></div>
        <div v-if="Number(editing.cashAdvance) > 0" class="col-12 form-text mt-0">Ang cash advance ay idadagdag sa iaabot at magiging bale sa Loans pagkabayad ng payslip.</div>
        <div class="col-12 fw-semibold text-danger mt-2">Deductions <span class="text-muted fw-normal">(optional)</span></div>
        <div class="col-4 col-md-2"><label class="form-label small" for="pSss">SSS</label><input id="pSss" v-model="editing.sss" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-4 col-md-2"><label class="form-label small" for="pPh">PhilHealth</label><input id="pPh" v-model="editing.philhealth" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-4 col-md-2"><label class="form-label small" for="pPi">Pag-IBIG</label><input id="pPi" v-model="editing.pagibig" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-6 col-md-3"><label class="form-label small" for="pOD">Other</label><input id="pOD" v-model="editing.otherDeduction" type="number" min="0" step="0.01" class="form-control form-control-sm" /></div>
        <div class="col-6 col-md-3"><label class="form-label small" for="pODR">Other remarks</label><input id="pODR" v-model="editing.otherDeductionRemarks" maxlength="120" class="form-control form-control-sm" /></div>
        <div class="col-8 col-md-6">
          <label class="form-label small" for="pLoan">Ikaltas sa bale</label>
          <select id="pLoan" v-model="editing.loan" class="form-select form-select-sm">
            <option value="">— Wala —</option>
            <option v-for="l in activeLoans" :key="l._id" :value="l._id">{{ l.day }} · {{ formatPeso(l.amount) }} (balanse {{ formatPeso(l.balance) }})</option>
          </select>
        </div>
        <div class="col-4 col-md-3"><label class="form-label small" for="pLD">Halaga</label><input id="pLD" v-model="editing.loanDeduction" type="number" min="0" step="0.01" class="form-control form-control-sm" :disabled="!editing.loan" /></div>
      </div>
      <div class="d-flex justify-content-between align-items-center mt-3 p-2 rounded bg-light">
        <span class="fw-semibold">Net pay</span><span class="fs-5 fw-bold" :class="preview < 0 ? 'text-danger' : 'text-success'">{{ formatPeso(preview) }}</span>
      </div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="editing = null">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="edBusy || preview < 0" @click="saveEditor"><span v-if="edBusy" class="spinner-border spinner-border-sm me-1"></span>Save</button>
      </template>
    </AppModal>

    <!-- Mark as paid -->
    <AppModal v-if="paying" :title="`Bayaran: ${formatPeso(paying.netPay)}`" icon="bi-cash" @close="paying = null">
      <div v-if="payErr" class="alert alert-danger py-2 small">{{ payErr }}</div>
      <label class="form-label small fw-semibold" for="payDay">Petsa ng bayad</label>
      <input id="payDay" v-model="payForm.paidDay" type="date" :max="today" class="form-control form-control-sm mb-2" />
      <label class="form-label small fw-semibold d-block">Saan galing ang pambayad? *</label>
      <div class="btn-group btn-group-sm" role="group" aria-label="Galing">
        <button v-for="s in SOURCES" :key="s[0]" type="button" class="btn" :class="payForm.source === s[0] ? 'btn-dark' : 'btn-outline-dark'" @click="payForm.source = s[0]">{{ s[1] }}</button>
      </div>
      <select v-if="payForm.source === 'KAHA'" v-model="payForm.method" class="form-select form-select-sm d-inline-block ms-2" style="width: 100px;" aria-label="Paraan"><option v-for="m in METHODS" :key="m[0]" :value="m[0]">{{ m[1] }}</option></select>
      <div class="form-text">{{ payForm.source === "KAHA" ? "Ibabawas sa Cash sa kaha sa petsa ng bayad." : payForm.source === "OWNER" ? "Sariling pera ng may-ari — hindi apektado ang kaha." : "" }}<template v-if="paying.loanDeduction"> Ikakaltas ang {{ formatPeso(paying.loanDeduction) }} sa bale.</template></div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="paying = null">Cancel</button>
        <button class="btn btn-success btn-sm fw-semibold" @click="confirmPay">Mark as paid</button>
      </template>
    </AppModal>
  </div>
</template>
