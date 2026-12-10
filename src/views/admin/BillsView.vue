<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import CashDrawerButton from "../../components/CashDrawerButton.vue";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";

// ============================================================================
// Monthly Bills — gaya ng online WRS: Add Bill (itaas), filter ng buwan,
// listahan (ibaba), Total at Daily (hinati sa operating days, hal. ÷26 kapag sarado tuwing Linggo
// — itinatakda sa Settings → Schedule → bawas sa net kita).
// Dagdag sa LPG: Owner o Kaha kapag may Date Paid.
// ============================================================================

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const today = businessDay();
const curYear = ref(Number(today.slice(0, 4)));
const curMonth = ref(Number(today.slice(5, 7)));
const monthKey = (y, m) => `${y}-${String(m).padStart(2, "0")}`;
const data = ref({ rows: [], total: 0, dailyCost: 0, days: 30, unpaid: 0 });
const loading = ref(false);
const submitting = ref(false);
const error = ref("");
const success = ref("");
const SOURCES = [["OWNER", "Owner", "bi-person-badge"], ["KAHA", "Kaha", "bi-cash-stack"]];
const METHODS = [["CASH", "Cash"], ["GCASH", "GCash"], ["BANK", "Bank"]];
const SUGGEST = ["Kuryente (Meralco)", "Tubig", "Upa", "Internet", "Business permit", "Load / Telepono"];
const blank = () => ({ item: "", amount: "", datePaid: "", month: curMonth.value, year: curYear.value, source: "", method: "CASH", notes: "" });
const form = reactive(blank());

async function load() {
  loading.value = true;
  error.value = "";
  try { data.value = (await api.get("/bills", { params: { month: monthKey(curYear.value, curMonth.value) } })).data; } catch (e) { error.value = errMsg(e, "Failed to load bills."); } finally { loading.value = false; }
}
watch([curMonth, curYear], load);
const monthLabel = computed(() => `${MONTHS[curMonth.value - 1]} ${curYear.value}`);

const payload = (f) => ({
  item: f.item, amount: Number(f.amount), month: monthKey(f.year, f.month), notes: f.notes,
  ...(f.datePaid ? { datePaid: f.datePaid, source: f.source, method: f.method } : {}),
});
async function submit() {
  error.value = "";
  if (!form.item.trim() || !(Number(form.amount) > 0)) { error.value = "Punan ang bill item at price."; return; }
  if (form.datePaid && !form.source) { error.value = "May Date Paid: piliin kung saan galing ang pambayad (Owner o Kaha)."; return; }
  submitting.value = true;
  try {
    await api.post("/bills", payload(form));
    success.value = "Bill recorded!";
    setTimeout(() => { success.value = ""; }, 2000);
    curMonth.value = form.month; curYear.value = form.year;
    Object.assign(form, blank());
    await load();
  } catch (e) { error.value = errMsg(e, "Failed to save bill."); } finally { submitting.value = false; }
}

const editingId = ref(null);
const editForm = reactive({});
function startEdit(b) {
  editingId.value = b._id;
  Object.assign(editForm, { item: b.item, amount: b.amount, datePaid: b.paidDay || "", month: Number(b.month.slice(5, 7)), year: Number(b.month.slice(0, 4)), source: b.source || "", method: b.method || "CASH", notes: b.notes });
}
async function saveEdit(id) {
  if (editForm.datePaid && !editForm.source) { error.value = "May Date Paid: piliin ang Owner o Kaha."; return; }
  try { await api.put(`/bills/${id}`, payload(editForm)); editingId.value = null; await load(); } catch (e) { error.value = errMsg(e, "Failed to update bill."); }
}
async function remove(b) {
  if (!confirm(`Delete this bill? (${b.item} · ${formatPeso(b.amount)})`)) return;
  try { await api.delete(`/bills/${b._id}`); await load(); } catch (e) { error.value = errMsg(e, "Failed to delete bill."); }
}

onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
      <h5 class="fw-bold text-primary mb-0"><i class="bi bi-receipt me-2"></i>Monthly Bills</h5>
      <CashDrawerButton align="end" reason="Bills" />
    </div>

    <div class="card shadow-sm border-0 rounded-4 mb-4">
      <div class="card-header bg-primary text-white rounded-top-4 py-2 px-3"><i class="bi bi-plus-circle me-2"></i>Add Bill</div>
      <div class="card-body">
        <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
        <div v-if="success" class="alert alert-success py-2 small">{{ success }}</div>
        <div class="row g-3">
          <div class="col-12 col-md-4">
            <label class="form-label small fw-semibold" for="bItem">Bill Item <span class="text-danger">*</span></label>
            <input id="bItem" v-model="form.item" type="text" maxlength="80" list="billSug" class="form-control" placeholder="e.g. Meralco, Tubig, Upa..." />
            <datalist id="billSug"><option v-for="s in SUGGEST" :key="s" :value="s" /></datalist>
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small fw-semibold" for="bAmt">Price <span class="text-danger">*</span></label>
            <div class="input-group"><span class="input-group-text">₱</span><input id="bAmt" v-model="form.amount" type="number" min="0" step="0.01" class="form-control" placeholder="0.00" /></div>
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small fw-semibold" for="bPaid">Date Paid</label>
            <input id="bPaid" v-model="form.datePaid" type="date" :max="today" class="form-control" />
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small fw-semibold" for="bMonth">Month</label>
            <select id="bMonth" v-model.number="form.month" class="form-select"><option v-for="(m, i) in MONTHS" :key="m" :value="i + 1">{{ m }}</option></select>
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small fw-semibold" for="bYear">Year</label>
            <input id="bYear" v-model.number="form.year" type="number" min="2020" max="2100" class="form-control" />
          </div>
          <div v-if="form.datePaid" class="col-12">
            <label class="form-label small fw-semibold d-block">Saan galing ang pambayad? <span class="text-danger">*</span></label>
            <div class="d-flex flex-wrap gap-2 align-items-center">
              <div class="btn-group" role="group" aria-label="Pinagmulan ng bayad">
                <button v-for="s in SOURCES" :key="s[0]" type="button" class="btn btn-sm" :class="form.source === s[0] ? 'btn-dark' : 'btn-outline-dark'" @click="form.source = s[0]"><i :class="['bi', s[2], 'me-1']"></i>{{ s[1] }}</button>
              </div>
              <div v-if="form.source === 'KAHA'" class="btn-group" role="group" aria-label="Paraan">
                <button v-for="m in METHODS" :key="m[0]" type="button" class="btn btn-sm" :class="form.method === m[0] ? 'btn-secondary' : 'btn-outline-secondary'" @click="form.method = m[0]">{{ m[1] }}</button>
              </div>
              <CashDrawerButton v-if="form.source === 'KAHA' && form.method === 'CASH'" label="Kumuha sa kaha" btn-class="btn-dark" reason="Bills" />
              <small class="text-muted">{{ form.source === "KAHA" ? "Ibabawas sa Cash sa kaha sa araw ng bayad." : form.source === "OWNER" ? "Sariling pera ng may-ari — hindi apektado ang kaha." : "" }}</small>
            </div>
          </div>
          <div class="col-12">
            <button class="btn btn-primary px-4" :disabled="submitting" @click="submit">
              <span v-if="submitting"><span class="spinner-border spinner-border-sm me-2"></span>Saving...</span>
              <span v-else><i class="bi bi-save me-2"></i>Add Bill</span>
            </button>
            <button class="btn btn-outline-secondary ms-2" @click="Object.assign(form, blank())"><i class="bi bi-x-circle me-1"></i>Clear</button>
          </div>
        </div>
      </div>
    </div>

    <div class="card shadow-sm border-0 rounded-4 mb-4">
      <div class="card-body py-2 px-3 d-flex align-items-center gap-3 flex-wrap">
        <select v-model.number="curMonth" class="form-select form-select-sm" style="width: 150px;" aria-label="Buwan"><option v-for="(m, i) in MONTHS" :key="m" :value="i + 1">{{ m }}</option></select>
        <input v-model.number="curYear" type="number" class="form-control form-control-sm" style="width: 100px;" aria-label="Taon" />
        <div class="ms-auto d-flex gap-3 flex-wrap">
          <span class="fw-bold text-danger small">Total: {{ formatPeso(data.total) }}</span>
          <span class="fw-bold text-warning small">Daily: {{ formatPeso(data.dailyCost) }} <small class="text-muted fw-normal">(÷{{ data.days }} operating days)</small></span>
          <span v-if="data.unpaid" class="small text-danger"><i class="bi bi-exclamation-circle me-1"></i>{{ data.unpaid }} hindi pa bayad</span>
        </div>
      </div>
    </div>

    <div class="card shadow-sm border-0 rounded-4">
      <div class="card-header bg-white rounded-top-4 py-2 px-3"><span class="fw-semibold text-primary"><i class="bi bi-list-ul me-2"></i>Bills — {{ monthLabel }}</span></div>
      <div class="card-body p-0">
        <div v-if="loading" class="text-center py-4"><span class="spinner-border text-primary"></span></div>
        <div v-else-if="!data.rows.length" class="text-center text-muted py-4 small">Walang bills para sa {{ monthLabel }}.</div>
        <div v-else class="table-responsive">
          <table class="table table-hover table-sm mb-0 small align-middle">
            <thead class="table-light"><tr><th class="ps-3">Bill Item</th><th class="text-end">Price</th><th>Date Paid</th><th class="text-center">Galing</th><th class="text-center">Month</th><th class="text-center">Year</th><th class="text-center">Actions</th></tr></thead>
            <tbody>
              <tr v-for="b in data.rows" :key="b._id">
                <template v-if="editingId !== b._id">
                  <td class="ps-3 fw-semibold">{{ b.item }}</td>
                  <td class="text-end">{{ formatPeso(b.amount) }}</td>
                  <td>{{ b.paidDay || "" }}<span v-if="!b.paidDay" class="badge text-bg-danger">Hindi pa bayad</span></td>
                  <td class="text-center"><span v-if="b.paidDay" class="badge" :class="b.source === 'KAHA' ? 'text-bg-warning' : 'text-bg-light border'">{{ b.source === "KAHA" ? `Kaha · ${METHODS.find((m) => m[0] === b.method)?.[1]}` : "Owner" }}</span><span v-else class="text-muted">—</span></td>
                  <td class="text-center">{{ MONTHS[Number(b.month.slice(5, 7)) - 1] }}</td>
                  <td class="text-center">{{ b.month.slice(0, 4) }}</td>
                  <td class="text-center text-nowrap">
                    <button class="btn btn-sm btn-outline-primary me-1" title="Edit" @click="startEdit(b)"><i class="bi bi-pencil"></i></button>
                    <button class="btn btn-sm btn-outline-danger" title="Delete" @click="remove(b)"><i class="bi bi-trash"></i></button>
                  </td>
                </template>
                <template v-else>
                  <td class="ps-3"><input v-model="editForm.item" type="text" class="form-control form-control-sm" aria-label="Bill item" /></td>
                  <td><input v-model="editForm.amount" type="number" step="0.01" class="form-control form-control-sm text-end" aria-label="Price" /></td>
                  <td><input v-model="editForm.datePaid" type="date" :max="today" class="form-control form-control-sm" aria-label="Date paid" /></td>
                  <td>
                    <select v-model="editForm.source" class="form-select form-select-sm" :disabled="!editForm.datePaid" aria-label="Galing"><option value="">—</option><option value="OWNER">Owner</option><option value="KAHA">Kaha</option></select>
                    <select v-if="editForm.source === 'KAHA' && editForm.datePaid" v-model="editForm.method" class="form-select form-select-sm mt-1" aria-label="Paraan"><option v-for="m in METHODS" :key="m[0]" :value="m[0]">{{ m[1] }}</option></select>
                  </td>
                  <td><select v-model.number="editForm.month" class="form-select form-select-sm" aria-label="Month"><option v-for="(m, i) in MONTHS" :key="m" :value="i + 1">{{ m.slice(0, 3) }}</option></select></td>
                  <td><input v-model.number="editForm.year" type="number" class="form-control form-control-sm" aria-label="Year" /></td>
                  <td class="text-center text-nowrap">
                    <button class="btn btn-sm btn-success me-1" title="Save" @click="saveEdit(b._id)"><i class="bi bi-check-lg"></i></button>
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
