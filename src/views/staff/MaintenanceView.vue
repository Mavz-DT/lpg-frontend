<script setup>
import { ref, reactive, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import CashDrawerButton from "../../components/CashDrawerButton.vue";
import { useAuthStore } from "../../stores/auth.js";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";

// ============================================================================
// Maintenance — gaya ng online WRS: Record Maintenance (itaas) + listahan (ibaba)
// na may "Last Changed" kada item (hal. ilang araw na mula sa huling change oil).
// Kasama sa gastos (Net kita). Kapag may halaga: Owner o Kaha gaya ng expenses.
// ============================================================================

const auth = useAuthStore();
const today = businessDay();
const data = ref({ rows: [], total: 0 });
const loading = ref(false);
const submitting = ref(false);
const error = ref("");
const success = ref("");
const SOURCES = [["OWNER", "Owner", "bi-person-badge"], ["KAHA", "Kaha", "bi-cash-stack"]];
const METHODS = [["CASH", "Cash"], ["GCASH", "GCash"], ["BANK", "Bank"]];
const blank = () => ({ item: "", qty: 1, amount: "", remarks: "", day: today, source: "", method: "CASH" });
const form = reactive(blank());

async function load() {
  loading.value = true;
  error.value = "";
  try { data.value = (await api.get("/maintenance")).data; } catch (e) { error.value = errMsg(e, "Hindi ma-load ang maintenance."); } finally { loading.value = false; }
}

const hasCost = (f) => Number(f.amount) > 0;
async function submit() {
  error.value = "";
  if (!form.item.trim()) { error.value = "Ilagay ang item (hal. Change oil — tricycle)."; return; }
  if (hasCost(form) && !form.source) { error.value = "Piliin kung saan galing ang pambayad: Owner o Kaha."; return; }
  submitting.value = true;
  try {
    await api.post("/maintenance", {
      item: form.item, qty: form.qty === "" ? 1 : Number(form.qty), amount: form.amount === "" ? 0 : Number(form.amount), remarks: form.remarks,
      day: auth.isAdmin ? form.day : today, source: hasCost(form) ? form.source : null, method: form.method,
    });
    success.value = "Maintenance recorded!";
    setTimeout(() => { success.value = ""; }, 2000);
    Object.assign(form, blank());
    await load();
  } catch (e) { error.value = errMsg(e, "Hindi ma-save."); } finally { submitting.value = false; }
}

function lastChanged(r) {
  if (!r.isLatest) return r.daysSincePrevious != null ? `${r.daysSincePrevious} araw mula sa nauna` : "";
  const ago = r.daysAgo === 0 ? "ngayong araw" : r.daysAgo === 1 ? "kahapon" : `${r.daysAgo} araw na`;
  return r.daysSincePrevious != null ? `${ago} · ${r.daysSincePrevious} araw mula sa nauna` : ago;
}

// Edit (ADMIN)
const editingId = ref(null);
const editForm = reactive({});
function startEdit(r) { editingId.value = r._id; Object.assign(editForm, { item: r.item, qty: r.qty, amount: r.amount, remarks: r.remarks, day: r.day, source: r.source || "", method: r.method }); }
async function saveEdit(id) {
  if (hasCost(editForm) && !editForm.source) { error.value = "Piliin kung Owner o Kaha."; return; }
  try {
    await api.put(`/maintenance/${id}`, { ...editForm, qty: Number(editForm.qty) || 0, amount: Number(editForm.amount) || 0, source: hasCost(editForm) ? editForm.source : null });
    editingId.value = null;
    await load();
  } catch (e) { error.value = errMsg(e, "Hindi ma-update."); }
}
async function remove(r) {
  if (!confirm(`I-delete ang maintenance record? (${r.item} · ${formatPeso(r.amount)})`)) return;
  try { await api.delete(`/maintenance/${r._id}`); await load(); } catch (e) { error.value = errMsg(e, "Hindi ma-delete."); }
}

onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
      <h5 class="fw-bold text-primary mb-0"><i class="bi bi-tools me-2"></i>Maintenance</h5>
      <CashDrawerButton align="end" reason="Maintenance" />
    </div>

    <div class="card shadow-sm border-0 rounded-4 mb-4">
      <div class="card-header bg-primary text-white rounded-top-4 py-2 px-3"><i class="bi bi-plus-circle me-2"></i>Record Maintenance</div>
      <div class="card-body">
        <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
        <div v-if="success" class="alert alert-success py-2 small">{{ success }}</div>
        <div class="row g-3">
          <div class="col-12 col-md-4">
            <label class="form-label small fw-semibold" for="mItem">Item <span class="text-danger">*</span></label>
            <input id="mItem" v-model="form.item" type="text" maxlength="80" class="form-control" list="mItems" placeholder="hal. Change oil — tricycle, Timbangan calibration" autocomplete="off" />
            <datalist id="mItems"><option v-for="r in data.rows.filter((x) => x.isLatest)" :key="r._id" :value="r.item" /></datalist>
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small fw-semibold" for="mQty">Qty</label>
            <input id="mQty" v-model="form.qty" type="number" min="0" class="form-control" />
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small fw-semibold" for="mAmt">Total Price</label>
            <div class="input-group"><span class="input-group-text">₱</span><input id="mAmt" v-model="form.amount" type="number" min="0" step="0.01" class="form-control" placeholder="0.00" /></div>
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small fw-semibold" for="mDate">Date</label>
            <input v-if="auth.isAdmin" id="mDate" v-model="form.day" type="date" :max="today" class="form-control" />
            <input v-else id="mDate" :value="today" type="date" class="form-control bg-light" readonly />
          </div>
          <div class="col-12 col-md-4">
            <label class="form-label small fw-semibold" for="mRem">Remarks</label>
            <input id="mRem" v-model="form.remarks" type="text" maxlength="200" class="form-control" placeholder="Optional..." />
          </div>
          <div v-if="hasCost(form)" class="col-12 col-md-8">
            <label class="form-label small fw-semibold d-block">Saan galing ang pambayad? <span class="text-danger">*</span></label>
            <div class="d-flex flex-wrap gap-2 align-items-center">
              <div class="btn-group" role="group" aria-label="Pinagmulan ng bayad">
                <button v-for="s in SOURCES" :key="s[0]" type="button" class="btn btn-sm" :class="form.source === s[0] ? 'btn-dark' : 'btn-outline-dark'" @click="form.source = s[0]">
                  <i :class="['bi', s[2], 'me-1']"></i>{{ s[1] }}
                </button>
              </div>
              <div v-if="form.source === 'KAHA'" class="btn-group" role="group" aria-label="Paraan">
                <button v-for="m in METHODS" :key="m[0]" type="button" class="btn btn-sm" :class="form.method === m[0] ? 'btn-secondary' : 'btn-outline-secondary'" @click="form.method = m[0]">{{ m[1] }}</button>
              </div>
              <CashDrawerButton v-if="form.source === 'KAHA' && form.method === 'CASH'" label="Kumuha sa kaha" btn-class="btn-dark" reason="Maintenance" />
              <small class="text-muted">{{ form.source === "KAHA" ? "Ibabawas sa Cash sa kaha (o GCash/Bank) ngayong araw." : form.source === "OWNER" ? "Sariling pera ng may-ari — hindi apektado ang kaha." : "" }}</small>
            </div>
          </div>
          <div class="col-12">
            <button class="btn btn-primary px-4" :disabled="submitting" @click="submit">
              <span v-if="submitting"><span class="spinner-border spinner-border-sm me-2"></span>Saving...</span>
              <span v-else><i class="bi bi-save me-2"></i>Record</span>
            </button>
            <button class="btn btn-outline-secondary ms-2" @click="Object.assign(form, blank())"><i class="bi bi-x-circle me-1"></i>Clear</button>
          </div>
        </div>
      </div>
    </div>

    <div class="card shadow-sm border-0 rounded-4">
      <div class="card-header bg-white rounded-top-4 py-2 px-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
        <span class="fw-semibold text-primary"><i class="bi bi-list-ul me-2"></i>Maintenance Records</span>
        <span class="small">Total: <strong class="text-danger">{{ formatPeso(data.total) }}</strong></span>
      </div>
      <div class="card-body p-0">
        <div v-if="loading" class="text-center py-4"><span class="spinner-border text-primary"></span></div>
        <div v-else-if="!data.rows.length" class="text-center text-muted py-4 small">Wala pang maintenance records.</div>
        <div v-else class="table-responsive">
          <table class="table table-hover table-sm mb-0 small align-middle">
            <thead class="table-light">
              <tr><th class="ps-3">Item</th><th class="text-center">Qty</th><th class="text-end">Total Price</th><th class="text-center">Galing</th><th>Date</th><th>Last Changed</th><th>Remarks</th><th v-if="auth.isAdmin" class="text-center">Actions</th></tr>
            </thead>
            <tbody>
              <tr v-for="r in data.rows" :key="r._id" :class="{ 'text-muted': !r.isLatest }">
                <template v-if="editingId !== r._id">
                  <td class="ps-3 fw-semibold">{{ r.item }} <span v-if="r.isLatest" class="badge text-bg-light border ms-1" style="font-size: 0.65rem;">latest</span></td>
                  <td class="text-center">{{ r.qty }}</td>
                  <td class="text-end">{{ formatPeso(r.amount) }}</td>
                  <td class="text-center"><span v-if="r.source" class="badge" :class="r.source === 'KAHA' ? 'text-bg-warning' : 'text-bg-light border'">{{ r.source === "KAHA" ? `Kaha · ${METHODS.find((m) => m[0] === r.method)?.[1]}` : "Owner" }}</span><span v-else class="text-muted">—</span></td>
                  <td>{{ r.day }}</td>
                  <td><span :class="r.isLatest && r.daysAgo >= 90 ? 'text-danger fw-semibold' : ''">{{ lastChanged(r) }}</span></td>
                  <td class="text-muted">{{ r.remarks }}</td>
                  <td v-if="auth.isAdmin" class="text-center text-nowrap">
                    <button class="btn btn-sm btn-outline-primary me-1" title="Edit" @click="startEdit(r)"><i class="bi bi-pencil"></i></button>
                    <button class="btn btn-sm btn-outline-danger" title="Delete" @click="remove(r)"><i class="bi bi-trash"></i></button>
                  </td>
                </template>
                <template v-else>
                  <td class="ps-3"><input v-model="editForm.item" type="text" class="form-control form-control-sm" aria-label="Item" /></td>
                  <td><input v-model="editForm.qty" type="number" min="0" class="form-control form-control-sm" aria-label="Qty" /></td>
                  <td><input v-model="editForm.amount" type="number" step="0.01" min="0" class="form-control form-control-sm text-end" aria-label="Total Price" /></td>
                  <td>
                    <select v-model="editForm.source" class="form-select form-select-sm" aria-label="Galing"><option value="">—</option><option value="OWNER">Owner</option><option value="KAHA">Kaha</option></select>
                    <select v-if="editForm.source === 'KAHA'" v-model="editForm.method" class="form-select form-select-sm mt-1" aria-label="Paraan"><option v-for="m in METHODS" :key="m[0]" :value="m[0]">{{ m[1] }}</option></select>
                  </td>
                  <td><input v-model="editForm.day" type="date" :max="today" class="form-control form-control-sm" aria-label="Date" /></td>
                  <td></td>
                  <td><input v-model="editForm.remarks" type="text" class="form-control form-control-sm" aria-label="Remarks" /></td>
                  <td class="text-center text-nowrap">
                    <button class="btn btn-sm btn-success me-1" title="Save" @click="saveEdit(r._id)"><i class="bi bi-check-lg"></i></button>
                    <button class="btn btn-sm btn-outline-secondary" title="Cancel" @click="editingId = null"><i class="bi bi-x-lg"></i></button>
                  </td>
                </template>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </div>
</template>
