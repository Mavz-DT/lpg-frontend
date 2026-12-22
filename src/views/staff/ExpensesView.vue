<script setup>
import { ref, reactive, computed, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import CashDrawerButton from "../../components/CashDrawerButton.vue";
import { useAuthStore } from "../../stores/auth.js";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";

// ============================================================================
// Daily Expenses — gaya ng online WRS: Record Expense (itaas) + Expenses Record (ibaba).
// STAFF: ngayong araw lang. ADMIN: kahit anong petsa, edit at delete.
// Dagdag sa LPG: kung saan galing ang pambayad (Owner o Kaha) — ang Kaha ay bawas sa Cash sa kaha.
// ============================================================================

const auth = useAuthStore();
const today = businessDay();
const selectedDate = ref(today);
const list = ref({ rows: [], total: 0, kaha: 0 });
const loading = ref(false);
const submitting = ref(false);
const error = ref("");
const success = ref("");
const items = ref([]);
const SOURCES = [["OWNER", "Owner", "bi-person-badge"], ["KAHA", "Kaha", "bi-cash-stack"]];
const METHODS = [["CASH", "Cash"], ["GCASH", "GCash"], ["BANK", "Bank"]];
const blank = () => ({ item: "", amount: "", qty: "", remarks: "", day: today, source: "", method: "CASH" });
const form = reactive(blank());

async function load() {
  loading.value = true;
  error.value = "";
  try { list.value = (await api.get("/expenses", { params: { day: selectedDate.value } })).data; } catch (e) { error.value = errMsg(e, "Failed to load expenses."); } finally { loading.value = false; }
}
watch(selectedDate, load);
async function loadItems() { try { items.value = (await api.get("/expenses/items")).data; } catch { /* hindi kritikal */ } }

// Item suggestions (mga dating gastos)
const showSug = ref(false);
const suggestions = computed(() => {
  const q = form.item.trim().toLowerCase();
  if (q.length < 1) return items.value.slice(0, 6);
  return items.value.filter((i) => i.item.toLowerCase().includes(q) && i.item.toLowerCase() !== q).slice(0, 6);
});
const hideSug = () => setTimeout(() => { showSug.value = false; }, 150);
function pickItem(i) { form.item = i.item; if (form.amount === "") form.amount = i.lastAmount; showSug.value = false; }

async function submit() {
  error.value = "";
  if (!form.item.trim() || !(Number(form.amount) > 0)) { error.value = "Punan ang item at price."; return; }
  if (!form.source) { error.value = "Piliin kung saan galing ang pambayad: Owner o Kaha."; return; }
  submitting.value = true;
  try {
    await api.post("/expenses", {
      item: form.item, amount: Number(form.amount), qty: form.qty === "" ? 0 : Number(form.qty), remarks: form.remarks,
      day: auth.isAdmin ? form.day : today, source: form.source, method: form.method,
    });
    success.value = "Expense recorded!";
    setTimeout(() => { success.value = ""; }, 2000);
    Object.assign(form, blank());
    if (selectedDate.value !== today) selectedDate.value = today; else await load();
    loadItems();
  } catch (e) { error.value = errMsg(e, "Failed to save expense."); } finally { submitting.value = false; }
}

// Edit (ADMIN)
const editingId = ref(null);
const editForm = reactive({});
function startEdit(e) { editingId.value = e._id; Object.assign(editForm, { item: e.item, amount: e.amount, qty: e.qty, remarks: e.remarks, day: e.day, source: e.source, method: e.method }); }
async function saveEdit(id) {
  try {
    await api.put(`/expenses/${id}`, { ...editForm, amount: Number(editForm.amount), qty: Number(editForm.qty) || 0 });
    editingId.value = null;
    await load();
  } catch (e) { error.value = errMsg(e, "Failed to update expense."); }
}
async function remove(e) {
  if (!confirm(`Delete this expense? (${e.item} · ${formatPeso(e.amount)})`)) return;
  try { await api.delete(`/expenses/${e._id}`); await load(); } catch (err) { error.value = errMsg(err, "Failed to delete expense."); }
}

onMounted(() => { load(); loadItems(); });
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-4">
      <h5 class="fw-bold text-primary mb-0"><i class="bi bi-cash-stack me-2"></i>Daily Expenses</h5>
      <CashDrawerButton align="end" reason="Gastos" />
    </div>

    <div class="card shadow-sm border-0 rounded-4 mb-4">
      <div class="card-header bg-primary text-white rounded-top-4 py-2 px-3"><i class="bi bi-plus-circle me-2"></i>Record Expense</div>
      <div class="card-body">
        <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
        <div v-if="success" class="alert alert-success py-2 small">{{ success }}</div>
        <div class="row g-3">
          <div class="col-12 col-md-4 position-relative">
            <label class="form-label small fw-semibold" for="eItem">Item <span class="text-danger">*</span></label>
            <input id="eItem" v-model="form.item" type="text" maxlength="80" class="form-control" placeholder="Expense item... (hal. Gasolina)" autocomplete="off"
              @focus="showSug = true" @blur="hideSug" @input="showSug = true" />
            <div v-if="showSug && suggestions.length" class="position-absolute bg-white border rounded-3 shadow-sm" style="z-index: 999; top: 100%; left: 12px; right: 12px;">
              <div v-for="i in suggestions" :key="i.item" class="px-3 py-2 small d-flex justify-content-between" role="button" @mousedown.prevent="pickItem(i)">
                <span><i class="bi bi-clock-history me-2 text-primary"></i>{{ i.item }}</span><span class="text-muted">{{ formatPeso(i.lastAmount) }}</span>
              </div>
            </div>
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small fw-semibold" for="eAmt">Total Price <span class="text-danger">*</span></label>
            <div class="input-group"><span class="input-group-text">₱</span><input id="eAmt" v-model="form.amount" type="number" min="0" step="0.01" class="form-control" placeholder="0.00" /></div>
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small fw-semibold" for="eQty">Qty Purchased</label>
            <input id="eQty" v-model="form.qty" type="number" min="0" class="form-control" placeholder="0" />
          </div>
          <div class="col-6 col-md-2">
            <label class="form-label small fw-semibold" for="eDate">Date</label>
            <input v-if="auth.isAdmin" id="eDate" v-model="form.day" type="date" :max="today" class="form-control" />
            <input v-else id="eDate" :value="today" type="date" class="form-control bg-light" readonly />
          </div>
          <div class="col-12 col-md-4">
            <label class="form-label small fw-semibold" for="eRem">Remarks</label>
            <input id="eRem" v-model="form.remarks" type="text" maxlength="200" class="form-control" placeholder="Optional..." />
          </div>
          <div class="col-12 col-md-8">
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
              <CashDrawerButton v-if="form.source === 'KAHA' && form.method === 'CASH'" label="Kumuha sa kaha" btn-class="btn-dark" reason="Gastos" />
              <small class="text-muted">{{ form.source === "KAHA" ? "Ibabawas sa Cash sa kaha (o GCash/Bank) ngayong araw." : form.source === "OWNER" ? "Sariling pera ng may-ari — hindi apektado ang kaha." : "" }}</small>
            </div>
          </div>
          <div v-if="auth.isAdmin || auth.enabledMenus.includes('pos')" class="col-12 small text-muted">
            <i class="bi bi-person-down me-1"></i>Personal ang gagastusan (hindi sa negosyo)? Itala sa <router-link to="/cash-count">Cash Count → Kinuha ng may-ari</router-link> para hindi mabawasan ang kita.
          </div>
          <div class="col-12">
            <button class="btn btn-primary px-4" :disabled="submitting" @click="submit">
              <span v-if="submitting"><span class="spinner-border spinner-border-sm me-2"></span>Saving...</span>
              <span v-else><i class="bi bi-save me-2"></i>Record Expense</span>
            </button>
            <button class="btn btn-outline-secondary ms-2" @click="Object.assign(form, blank())"><i class="bi bi-x-circle me-1"></i>Clear</button>
          </div>
        </div>
      </div>
    </div>

    <div class="card shadow-sm border-0 rounded-4">
      <div class="card-header bg-white rounded-top-4 py-2 px-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
        <span class="fw-semibold text-primary"><i class="bi bi-list-ul me-2"></i>Expenses Record</span>
        <div class="d-flex align-items-center gap-3">
          <span class="small">Total: <strong class="text-danger">{{ formatPeso(list.total) }}</strong> <span class="text-muted">(kaha {{ formatPeso(list.kaha) }})</span></span>
          <input v-if="auth.isAdmin" v-model="selectedDate" type="date" :max="today" class="form-control form-control-sm" style="width: 160px;" aria-label="Petsa" />
          <span v-else class="small text-muted"><i class="bi bi-calendar me-1"></i>{{ selectedDate }}</span>
        </div>
      </div>
      <div class="card-body p-0">
        <div v-if="loading" class="text-center py-4"><span class="spinner-border text-primary"></span></div>
        <div v-else-if="!list.rows.length" class="text-center text-muted py-4 small">Walang expense records para sa petsang ito.</div>
        <div v-else class="table-responsive">
          <table class="table table-hover table-sm mb-0 small align-middle">
            <thead class="table-light">
              <tr><th class="ps-3">Item</th><th class="text-end">Price</th><th class="text-center">Qty</th><th>Remarks</th><th class="text-center">Galing</th><th>Date</th><th class="text-center">Recorded By</th><th v-if="auth.isAdmin" class="text-center">Actions</th></tr>
            </thead>
            <tbody>
              <tr v-for="e in list.rows" :key="e._id">
                <template v-if="editingId !== e._id">
                  <td class="ps-3 fw-semibold">{{ e.item }}</td>
                  <td class="text-end">{{ formatPeso(e.amount) }}</td>
                  <td class="text-center">{{ e.qty || "—" }}</td>
                  <td class="text-muted">{{ e.remarks }}</td>
                  <td class="text-center"><span class="badge" :class="e.source === 'KAHA' ? 'text-bg-warning' : 'text-bg-light border'">{{ e.source === "KAHA" ? `Kaha · ${METHODS.find((m) => m[0] === e.method)?.[1]}` : "Owner" }}</span></td>
                  <td>{{ e.day }}</td>
                  <td class="text-center"><span class="badge bg-light text-dark border" style="font-size: 0.7rem;"><i class="bi bi-person-badge me-1"></i>{{ e.createdByName || "—" }}</span></td>
                  <td v-if="auth.isAdmin" class="text-center text-nowrap">
                    <button class="btn btn-sm btn-outline-primary me-1" title="Edit" @click="startEdit(e)"><i class="bi bi-pencil"></i></button>
                    <button class="btn btn-sm btn-outline-danger" title="Delete" @click="remove(e)"><i class="bi bi-trash"></i></button>
                  </td>
                </template>
                <template v-else>
                  <td class="ps-3"><input v-model="editForm.item" type="text" class="form-control form-control-sm" aria-label="Item" /></td>
                  <td><input v-model="editForm.amount" type="number" step="0.01" class="form-control form-control-sm text-end" aria-label="Price" /></td>
                  <td><input v-model="editForm.qty" type="number" min="0" class="form-control form-control-sm" aria-label="Qty" /></td>
                  <td><input v-model="editForm.remarks" type="text" class="form-control form-control-sm" aria-label="Remarks" /></td>
                  <td>
                    <select v-model="editForm.source" class="form-select form-select-sm" aria-label="Galing"><option value="OWNER">Owner</option><option value="KAHA">Kaha</option></select>
                    <select v-if="editForm.source === 'KAHA'" v-model="editForm.method" class="form-select form-select-sm mt-1" aria-label="Paraan"><option v-for="m in METHODS" :key="m[0]" :value="m[0]">{{ m[1] }}</option></select>
                  </td>
                  <td><input v-model="editForm.day" type="date" :max="today" class="form-control form-control-sm" aria-label="Date" /></td>
                  <td></td>
                  <td class="text-center text-nowrap">
                    <button class="btn btn-sm btn-success me-1" title="Save" @click="saveEdit(e._id)"><i class="bi bi-check-lg"></i></button>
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
