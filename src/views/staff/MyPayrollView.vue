<script setup>
import { ref, computed, watch, onMounted } from "vue";
import { useRoute } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";
import { printPayslip } from "../../utils/payslipPrint.js";

// ============================================================================
// My Attendance / My Payslips / My Loans — gaya ng WRS employee pages.
// Para sa STAFF/RIDER na naka-link sa isang empleyado. Published na payslip lang.
// ============================================================================

const route = useRoute();
const auth = useAuthStore();
const TAB_BY_PATH = { "/my-attendance": "attendance", "/my-payslips": "payslips", "/my-loans": "loans" };
const tab = computed(() => TAB_BY_PATH[route.path] || "payslips");
const month = ref(businessDay().slice(0, 7));
const data = ref(null);
const loading = ref(true);
const error = ref("");
const STATUS = { PRESENT: ["Present", "success"], LATE: ["Late", "warning"], HALFDAY: ["Half day", "info"], OT: ["OT", "primary"], ABSENT: ["Absent", "danger"], RESTDAY: ["Rest day", "secondary"] };
const TITLES = { attendance: ["My Attendance", "bi-calendar-check"], payslips: ["My Payslips", "bi-wallet2"], loans: ["My Loans", "bi-cash-coin"] };

async function load() {
  loading.value = true;
  error.value = "";
  try { data.value = (await api.get("/employees/me", { params: { month: month.value } })).data; } catch (e) { error.value = errMsg(e); } finally { loading.value = false; }
}
watch(month, load);
const print = (p) => printPayslip(p, { businessName: auth.businessName, employee: data.value?.employee || {} });
onMounted(load);
</script>

<template>
  <div>
    <h5 class="fw-bold text-primary mb-1"><i :class="['bi', TITLES[tab][1], 'me-2']"></i>{{ TITLES[tab][0] }}</h5>
    <p v-if="data" class="small text-muted mb-3">{{ data.employee.name }} · {{ data.employee.position }}</p>
    <div v-if="error" class="alert alert-warning py-2 small">{{ error }}</div>
    <div v-if="loading" class="text-center py-5"><span class="spinner-border text-primary"></span></div>

    <template v-else-if="data">
      <div v-if="tab === 'attendance'" class="card shadow-sm border-0 rounded-4">
        <div class="card-header bg-white d-flex flex-wrap justify-content-between align-items-center gap-2">
          <input v-model="month" type="month" class="form-control form-control-sm" style="width: 170px;" aria-label="Buwan" />
          <div class="small d-flex flex-wrap gap-2">
            <span class="badge text-bg-success">Present {{ data.attendance.summary.present }}</span><span class="badge text-bg-warning">Late {{ data.attendance.summary.late }}</span>
            <span class="badge text-bg-info">Half {{ data.attendance.summary.halfday }}</span><span class="badge text-bg-primary">OT {{ data.attendance.summary.ot }}</span>
            <span class="badge text-bg-danger">Absent {{ data.attendance.summary.absent }}</span>
          </div>
        </div>
        <div class="card-body p-0">
          <div v-if="!data.attendance.rows.length" class="text-center text-muted py-4 small">Walang attendance sa buwang ito.</div>
          <div v-else class="table-responsive">
            <table class="table table-sm mb-0 small">
              <tbody>
                <tr v-for="a in data.attendance.rows" :key="a._id">
                  <td class="ps-3">{{ a.day }}</td>
                  <td><span class="badge" :class="`text-bg-${STATUS[a.status][1]}`">{{ STATUS[a.status][0] }}</span> <span class="text-muted">{{ a.timeIn }}{{ a.otHours ? ` · ${a.otHours}h OT` : "" }}</span></td>
                  <td class="text-end pe-3">{{ formatPeso(a.pay) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div v-if="tab === 'payslips'">
        <div v-if="!data.payslips.length" class="text-center text-muted py-5 small">Wala pang payslip na naipadala sa iyo.</div>
        <div v-for="p in data.payslips" :key="p._id" class="card shadow-sm border-0 rounded-4 mb-3">
          <div class="card-body d-flex flex-wrap justify-content-between align-items-center gap-2">
            <div>
              <div class="fw-semibold">{{ p.kind === "DAILY" ? `Sahod ${p.from}` : `${p.from} – ${p.to}` }}</div>
              <small class="text-muted">
                <template v-if="p.kind !== 'DAILY'">{{ p.entries.length }} araw · </template>Sahod {{ formatPeso(p.totalBasePay + p.totalAdjustments + p.totalAllowances) }}<template v-if="p.totalOtPay"> (OT {{ formatPeso(p.totalOtPay) }})</template><template v-if="p.bonus"> · Bonus {{ formatPeso(p.bonus) }}</template><template v-if="p.cashAdvance"> · Cash adv. {{ formatPeso(p.cashAdvance) }}</template><template v-if="p.totalDeductions"> · Bawas −{{ formatPeso(p.totalDeductions) }}</template>
              </small>
            </div>
            <div class="d-flex align-items-center gap-2">
              <span class="badge" :class="p.paid ? 'text-bg-success' : 'text-bg-warning'">{{ p.paid ? `Bayad ${p.paidDay}` : "Hindi pa bayad" }}</span>
              <span class="fs-5 fw-bold text-success">{{ formatPeso(p.netPay) }}</span>
              <button class="btn btn-sm btn-outline-secondary" title="Tingnan / Print" @click="print(p)"><i class="bi bi-printer"></i></button>
            </div>
          </div>
        </div>
      </div>

      <div v-if="tab === 'loans'">
        <div class="alert py-2 small" :class="data.loanBalance ? 'alert-danger' : 'alert-success'">Kabuuang balanse ng bale: <strong>{{ formatPeso(data.loanBalance) }}</strong></div>
        <div v-if="!data.loans.length" class="text-center text-muted py-4 small">Walang bale.</div>
        <div v-for="l in data.loans" :key="l._id" class="card shadow-sm border-0 rounded-4 mb-3">
          <div class="card-header bg-white d-flex justify-content-between">
            <span><span class="badge me-1" :class="l.kind === 'CASH_ADVANCE' ? 'text-bg-info' : 'text-bg-primary'">{{ l.kind === "CASH_ADVANCE" ? "Cash Advance" : "Bale" }}</span><strong>{{ formatPeso(l.amount) }}</strong> <span class="text-muted small">· {{ l.day }}{{ l.remarks ? ` · ${l.remarks}` : "" }}</span></span>
            <span class="badge" :class="l.status === 'SETTLED' ? 'text-bg-success' : 'text-bg-danger'">{{ l.status === "SETTLED" ? "Bayad na" : `Balanse ${formatPeso(l.balance)}` }}</span>
          </div>
          <ul v-if="l.payments.length" class="list-group list-group-flush small">
            <li v-for="p in l.payments" :key="p._id" class="list-group-item d-flex justify-content-between">
              <span>{{ p.day }} · {{ p.via === "PAYSLIP" ? (p.remarks || "Kinaltas sa sahod") : "Cash na bayad" }}</span><span>{{ formatPeso(p.amount) }}</span>
            </li>
          </ul>
        </div>
      </div>
    </template>
  </div>
</template>
