<script setup>
import { ref, reactive, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import AppModal from "../../components/AppModal.vue";
import { formatPeso } from "../../composables/useMoney.js";

// ============================================================================
// Employees — gaya ng online WRS (Daily rate lang ang pasahod sa LPG).
// Mula rito: Attendance, Payslips at Bale ng bawat empleyado.
// ============================================================================

const rows = ref([]);
const users = ref([]);
const loading = ref(true);
const error = ref("");
const flash = ref("");
const notify = (m) => { flash.value = m; setTimeout(() => { if (flash.value === m) flash.value = ""; }, 4000); };

async function load() {
  loading.value = true;
  try { rows.value = (await api.get("/employees")).data; } catch (e) { error.value = errMsg(e); } finally { loading.value = false; }
}
async function loadUsers() {
  try { users.value = (await api.get("/users")).data.users.filter((u) => u.role !== "ADMIN"); } catch { /* hindi kritikal */ }
}

const formOpen = ref(false);
const formErr = ref("");
const busy = ref(false);
const blank = () => ({ _id: "", name: "", position: "", hireDate: "", dailyRate: "", otRate: 1.25, expectedTimeIn: "", user: "", notes: "", active: true });
const form = reactive(blank());
function openAdd() { Object.assign(form, blank()); formErr.value = ""; formOpen.value = true; }
function openEdit(e) {
  Object.assign(form, { ...blank(), ...e, user: e.user?._id || "" });
  formErr.value = "";
  formOpen.value = true;
}
async function save() {
  formErr.value = "";
  busy.value = true;
  try {
    const body = { name: form.name, position: form.position, hireDate: form.hireDate, dailyRate: form.dailyRate, otRate: form.otRate, expectedTimeIn: form.expectedTimeIn, user: form.user || null, notes: form.notes, active: form.active };
    if (form._id) await api.put(`/employees/${form._id}`, body); else await api.post("/employees", body);
    notify(form._id ? `Na-update si ${form.name}.` : `Naidagdag si ${form.name}.`);
    formOpen.value = false;
    await load();
  } catch (e) { formErr.value = errMsg(e); } finally { busy.value = false; }
}
async function remove(e) {
  if (!confirm(`Alisin si ${e.name}? (Kapag may records na, ide-deactivate lang.)`)) return;
  try {
    const r = (await api.delete(`/employees/${e._id}`)).data;
    notify(r.deactivated ? `Na-deactivate si ${e.name} (may records na).` : `Na-delete si ${e.name}.`);
    await load();
  } catch (err) { error.value = errMsg(err); }
}
const linkedTo = (id) => rows.value.find((r) => r.user?._id === id && r._id !== form._id);

onMounted(() => { load(); loadUsers(); });
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold text-primary mb-0"><i class="bi bi-people me-2"></i>Employees</h5>
        <small class="text-muted">Daily rate, attendance, payslips at bale</small>
      </div>
      <div class="d-flex gap-2">
        <router-link to="/attendance" class="btn btn-outline-primary btn-sm"><i class="bi bi-person-check me-1"></i>Attendance</router-link>
        <button class="btn btn-primary btn-sm fw-semibold" @click="openAdd"><i class="bi bi-person-plus me-1"></i>Bagong Empleyado</button>
      </div>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>

    <div class="card border-0 shadow-sm rounded-4">
      <div class="card-body p-0">
        <div v-if="loading" class="text-center py-5"><span class="spinner-border text-primary"></span></div>
        <div v-else-if="!rows.length" class="text-center text-muted py-5 small">Wala pang empleyado. Pindutin ang "Bagong Empleyado".</div>
        <div v-else class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light">
              <tr><th class="ps-3">Pangalan</th><th class="text-end">Daily rate</th><th class="text-center">Araw (buwang ito)</th><th class="text-end">Sahod (buwang ito)</th><th class="text-end">Bale</th><th>Account</th><th>Status</th><th class="text-end pe-3"></th></tr>
            </thead>
            <tbody>
              <tr v-for="e in rows" :key="e._id" :class="{ 'opacity-50': !e.active }">
                <td class="ps-3"><router-link :to="`/employees/${e._id}`" class="fw-semibold text-decoration-none">{{ e.name }}</router-link><div class="text-muted" style="font-size: 0.7rem;">{{ e.position }}</div></td>
                <td class="text-end">{{ formatPeso(e.dailyRate) }}</td>
                <td class="text-center">{{ e.monthDays }}</td>
                <td class="text-end">{{ formatPeso(e.monthPay) }}</td>
                <td class="text-end" :class="e.loanBalance > 0 ? 'text-danger fw-semibold' : 'text-muted'">{{ formatPeso(e.loanBalance) }}</td>
                <td><span v-if="e.user" class="badge text-bg-light border"><i class="bi bi-person-badge me-1"></i>{{ e.user.username }}</span><span v-else class="text-muted">—</span></td>
                <td><span class="badge" :class="e.active ? 'text-bg-success' : 'text-bg-secondary'">{{ e.active ? "Active" : "Inactive" }}</span></td>
                <td class="text-end pe-3 text-nowrap">
                  <router-link :to="`/employees/${e._id}`" class="btn btn-sm btn-outline-success me-1" title="Attendance, Payslips, Bale"><i class="bi bi-wallet2"></i></router-link>
                  <button class="btn btn-sm btn-outline-primary me-1" title="Edit" @click="openEdit(e)"><i class="bi bi-pencil"></i></button>
                  <button class="btn btn-sm btn-outline-danger" title="Alisin" @click="remove(e)"><i class="bi bi-trash"></i></button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <AppModal v-if="formOpen" :title="form._id ? `Edit ${form.name}` : 'Bagong Empleyado'" icon="bi-person-vcard" @close="formOpen = false">
      <div v-if="formErr" class="alert alert-danger py-2 small">{{ formErr }}</div>
      <div class="row g-2">
        <div class="col-8"><label class="form-label small fw-semibold" for="eName">Pangalan *</label><input id="eName" v-model="form.name" maxlength="80" class="form-control form-control-sm" /></div>
        <div class="col-4"><label class="form-label small fw-semibold" for="ePos">Posisyon</label><input id="ePos" v-model="form.position" maxlength="60" class="form-control form-control-sm" placeholder="hal. Rider" /></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="eRate">Daily rate *</label><div class="input-group input-group-sm"><span class="input-group-text">₱</span><input id="eRate" v-model="form.dailyRate" type="number" min="0" step="0.01" class="form-control" /></div></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="eOt">OT rate</label><input id="eOt" v-model="form.otRate" type="number" min="0" step="0.05" class="form-control form-control-sm" /><div class="form-text">OT kada oras = (daily ÷ 8) × {{ form.otRate || 0 }}</div></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="eHire">Hire date</label><input id="eHire" v-model="form.hireDate" type="date" class="form-control form-control-sm" /></div>
        <div class="col-6"><label class="form-label small fw-semibold" for="eTime">Oras ng pasok</label><input id="eTime" v-model="form.expectedTimeIn" type="time" class="form-control form-control-sm" /></div>
        <div class="col-12">
          <label class="form-label small fw-semibold" for="eUser">Account (para makita niya ang sariling payslip)</label>
          <select id="eUser" v-model="form.user" class="form-select form-select-sm">
            <option value="">— Walang account —</option>
            <option v-for="u in users" :key="u._id" :value="u._id" :disabled="!!linkedTo(u._id)">{{ u.username }} ({{ u.role }}){{ linkedTo(u._id) ? ` · naka-link kay ${linkedTo(u._id).name}` : "" }}</option>
          </select>
        </div>
        <div class="col-12"><label class="form-label small fw-semibold" for="eNotes">Notes</label><input id="eNotes" v-model="form.notes" maxlength="200" class="form-control form-control-sm" /></div>
        <div v-if="form._id" class="col-12"><div class="form-check form-switch"><input id="eAct" v-model="form.active" class="form-check-input" type="checkbox" /><label class="form-check-label small" for="eAct">Active</label></div></div>
      </div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="formOpen = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="busy || !form.name || form.dailyRate === ''" @click="save"><span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>Save</button>
      </template>
    </AppModal>
  </div>
</template>
