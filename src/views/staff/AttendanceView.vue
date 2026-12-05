<script setup>
import { ref, reactive, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";

// ============================================================================
// Attendance — gaya ng online WRS. STAFF (may "attendance" menu): ngayong araw lang.
// ADMIN: kahit anong petsa, nakikita ang sahod kada araw (labor cost).
// Naka-lock ang araw na kasama na sa payslip.
// ============================================================================

const auth = useAuthStore();
const today = businessDay();
const day = ref(today);
const data = ref({ rows: [], marked: 0 });
const loading = ref(false);
const error = ref("");
const savingId = ref("");
const STATUSES = [
  ["PRESENT", "Present", "success"], ["LATE", "Late", "warning"], ["HALFDAY", "Half day", "info"],
  ["OT", "OT", "primary"], ["ABSENT", "Absent", "danger"], ["RESTDAY", "Rest day", "secondary"],
];
const extra = reactive({}); // employeeId → { timeIn, otHours }

async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = (await api.get("/attendance", { params: { day: day.value } })).data;
    for (const r of data.value.rows) extra[r.employee._id] = { timeIn: r.attendance?.timeIn || r.employee.expectedTimeIn || "", otHours: r.attendance?.otHours || "" };
  } catch (e) { error.value = errMsg(e, "Hindi ma-load ang attendance."); } finally { loading.value = false; }
}
watch(day, load);

async function mark(r, status) {
  error.value = "";
  const x = extra[r.employee._id];
  if (status === "LATE" && !x.timeIn) { error.value = `Ilagay ang oras ng dating ni ${r.employee.name}.`; return; }
  if (status === "OT" && !(Number(x.otHours) > 0)) { error.value = `Ilagay ang OT hours ni ${r.employee.name}.`; return; }
  savingId.value = r.employee._id;
  try {
    await api.put("/attendance", { employeeId: r.employee._id, day: day.value, status, timeIn: x.timeIn, otHours: Number(x.otHours) || 0 });
    await load();
  } catch (e) { error.value = errMsg(e, "Hindi ma-save."); } finally { savingId.value = ""; }
}
async function clear(r) {
  if (!confirm(`Burahin ang attendance ni ${r.employee.name}?`)) return;
  try { await api.delete(`/attendance/${r.attendance._id}`); await load(); } catch (e) { error.value = errMsg(e); }
}
onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
      <h5 class="fw-bold text-primary mb-0"><i class="bi bi-person-check me-2"></i>Attendance</h5>
      <div class="d-flex align-items-center gap-2">
        <input v-if="auth.isAdmin" v-model="day" type="date" :max="today" class="form-control form-control-sm" style="width: 160px;" aria-label="Petsa" />
        <span v-else class="small text-muted"><i class="bi bi-calendar me-1"></i>{{ day }}</span>
        <router-link v-if="auth.isAdmin" to="/employees" class="btn btn-sm btn-outline-primary"><i class="bi bi-people me-1"></i>Employees</router-link>
      </div>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

    <div class="card shadow-sm border-0 rounded-4">
      <div class="card-header bg-white rounded-top-4 py-2 px-3 d-flex justify-content-between flex-wrap gap-2">
        <span class="fw-semibold text-primary"><i class="bi bi-list-check me-2"></i>{{ data.marked }} / {{ data.rows.length }} na-mark</span>
        <span v-if="auth.isAdmin" class="small">Labor cost: <strong class="text-danger">{{ formatPeso(data.laborCost || 0) }}</strong></span>
      </div>
      <div class="card-body p-0">
        <div v-if="loading" class="text-center py-4"><span class="spinner-border text-primary"></span></div>
        <div v-else-if="!data.rows.length" class="text-center text-muted py-4 small">
          Wala pang empleyado.<template v-if="auth.isAdmin"> Magdagdag sa <router-link to="/employees">Employees</router-link>.</template>
        </div>
        <ul v-else class="list-group list-group-flush">
          <li v-for="r in data.rows" :key="r.employee._id" class="list-group-item px-3 py-3">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
              <div>
                <span class="fw-semibold">{{ r.employee.name }}</span>
                <span class="text-muted small ms-1">{{ r.employee.position }}</span>
                <span v-if="r.attendance" class="badge ms-2" :class="`text-bg-${STATUSES.find((s) => s[0] === r.attendance.status)?.[2]}`">
                  {{ STATUSES.find((s) => s[0] === r.attendance.status)?.[1] }}<template v-if="r.attendance.status === 'LATE'"> · {{ r.attendance.timeIn }}</template><template v-if="r.attendance.status === 'OT'"> · {{ r.attendance.otHours }}h</template>
                </span>
                <span v-if="r.attendance?.locked" class="badge text-bg-light border ms-1" title="Kasama na sa payslip"><i class="bi bi-lock-fill"></i> payslip</span>
              </div>
              <div class="small">
                <span v-if="auth.isAdmin && r.attendance" class="fw-semibold">{{ formatPeso(r.attendance.pay) }}</span>
                <span v-if="r.attendance" class="text-muted ms-2" style="font-size: 0.7rem;">by {{ r.attendance.markedByName }}</span>
              </div>
            </div>
            <div class="d-flex flex-wrap gap-1 align-items-center">
              <button v-for="s in STATUSES" :key="s[0]" type="button" class="btn btn-sm" :disabled="r.attendance?.locked || savingId === r.employee._id"
                :class="r.attendance?.status === s[0] ? `btn-${s[2]}` : `btn-outline-${s[2]}`" @click="mark(r, s[0])">{{ s[1] }}</button>
              <input v-model="extra[r.employee._id].timeIn" type="time" class="form-control form-control-sm ms-2" style="width: 110px;" :disabled="r.attendance?.locked" :aria-label="`Time in ni ${r.employee.name}`" title="Oras ng dating (para sa Late)" />
              <input v-model="extra[r.employee._id].otHours" type="number" min="0" step="0.5" class="form-control form-control-sm" style="width: 80px;" placeholder="OT h" :disabled="r.attendance?.locked" :aria-label="`OT hours ni ${r.employee.name}`" />
              <button v-if="r.attendance && !r.attendance.locked" class="btn btn-sm btn-link text-danger" title="Burahin" @click="clear(r)"><i class="bi bi-x-circle"></i></button>
            </div>
          </li>
        </ul>
      </div>
    </div>
    <p class="small text-muted mt-2 mb-0"><i class="bi bi-info-circle me-1"></i>Present/Late = buong daily rate · Half day = kalahati · OT = daily + (daily ÷ 8 × OT rate × oras) · Absent/Rest day = wala.</p>
  </div>
</template>
