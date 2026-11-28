<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { exportCsv } from "../../utils/exportReport.js";

// Safety log (✅ Phase 6c): leak check / cylinder inspection — TALA LANG (walang galaw sa stock)
const CHECK = { LEAK: "Leak check", VALVE_REGULATOR: "Valve / regulator", VISUAL: "Visual (kalawang, yupi)", HOSE: "Hose", OTHER: "Iba pa" };
const ACTION = { REMOVED_FROM_SALE: "Inalis sa benta", RETURNED_TO_REFILLER: "Ibinalik sa refiller", CONDEMNED: "Na-condemn", OTHER: "Iba pa" };

const products = ref([]);
const data = ref(null);
const filter = reactive({ result: "", page: 1 });
const error = ref("");
const flash = ref("");
const busy = ref(false);
const form = reactive({ productId: "", serialNo: "", checkType: "LEAK", result: "PASS", action: "", note: "" });
const fmt = (d) => new Date(d).toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
const failNeedsMore = computed(() => form.result === "FAIL" && (!form.action || form.note.trim().length < 3));

async function load() {
  try { data.value = (await api.get("/safety", { params: { result: filter.result || undefined, page: filter.page } })).data; }
  catch (e) { error.value = errMsg(e); }
}
async function submit() {
  error.value = "";
  busy.value = true;
  try {
    await api.post("/safety", { ...form, action: form.result === "FAIL" ? form.action : undefined, productId: form.productId || undefined });
    flash.value = form.result === "FAIL"
      ? "Naitala ang FAIL. Kung kailangang bawasan ang stock, gamitin ang Adjust sa Inventory (ADMIN)."
      : "Naitala ang check.";
    Object.assign(form, { serialNo: "", result: "PASS", action: "", note: "" });
    filter.page = 1;
    await load();
  } catch (e) { error.value = errMsg(e); } finally { busy.value = false; }
}
function csv() {
  exportCsv("lpg-safety-log", [
    { key: "at", label: "Kailan", type: "text", get: (r) => fmt(r.at) },
    { key: "cyl", label: "Cylinder", type: "text", get: (r) => [r.brand, r.size].filter(Boolean).join(" ") },
    { key: "serialNo", label: "Serial / tag", type: "text" },
    { key: "check", label: "Uri", type: "text", get: (r) => CHECK[r.checkType] },
    { key: "result", label: "Resulta", type: "text" },
    { key: "act", label: "Aksyon", type: "text", get: (r) => (r.action ? ACTION[r.action] : "") },
    { key: "note", label: "Note", type: "text" },
    { key: "username", label: "Sino", type: "text" },
  ], data.value?.rows || []);
}

onMounted(async () => {
  try { products.value = (await api.get("/products")).data; } catch { /* ok */ }
  load();
});
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-shield-check me-2 text-primary"></i>Safety Log</h5>
        <small class="text-muted">Leak check at inspection ng cylinder — tala lang, walang galaw sa inventory</small>
      </div>
      <div v-if="data" class="small text-muted">Huling 30 araw: <strong class="text-body">{{ data.last30.checks }}</strong> check ·
        <strong :class="data.last30.fails ? 'text-danger' : 'text-body'">{{ data.last30.fails }}</strong> fail</div>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>

    <div class="row g-3">
      <div class="col-12 col-lg-4">
        <div class="card border-0 shadow-sm"><div class="card-body">
          <h6 class="fw-bold mb-2">Bagong check</h6>
          <label class="form-label small fw-semibold mb-0">Cylinder</label>
          <select v-model="form.productId" class="form-select form-select-sm mb-2">
            <option value="">— Hindi tiyak / pangkalahatan —</option>
            <option v-for="p in products" :key="p._id" :value="p._id">{{ p.brand }} {{ p.size }}</option>
          </select>
          <label class="form-label small fw-semibold mb-0">Serial / tag no. <span class="text-muted fw-normal">(optional)</span></label>
          <input v-model="form.serialNo" type="text" maxlength="60" class="form-control form-control-sm mb-2" />
          <label class="form-label small fw-semibold mb-0">Uri ng check</label>
          <select v-model="form.checkType" class="form-select form-select-sm mb-2">
            <option v-for="(l, k) in CHECK" :key="k" :value="k">{{ l }}</option>
          </select>
          <div class="btn-group btn-group-sm w-100 mb-2" role="group" aria-label="Resulta">
            <button type="button" class="btn" :class="form.result === 'PASS' ? 'btn-success' : 'btn-outline-success'" @click="form.result = 'PASS'"><i class="bi bi-check2 me-1"></i>Pass</button>
            <button type="button" class="btn" :class="form.result === 'FAIL' ? 'btn-danger' : 'btn-outline-danger'" @click="form.result = 'FAIL'"><i class="bi bi-x-lg me-1"></i>Fail</button>
          </div>
          <template v-if="form.result === 'FAIL'">
            <label class="form-label small fw-semibold mb-0">Ginawang aksyon *</label>
            <select v-model="form.action" class="form-select form-select-sm mb-2">
              <option value="" disabled>Piliin…</option>
              <option v-for="(l, k) in ACTION" :key="k" :value="k">{{ l }}</option>
            </select>
          </template>
          <label class="form-label small fw-semibold mb-0">Note <span v-if="form.result === 'FAIL'" class="text-danger">*</span></label>
          <input v-model="form.note" type="text" maxlength="300" class="form-control form-control-sm mb-2" :placeholder="form.result === 'FAIL' ? 'Ano ang nakitang problema?' : ''" />
          <button class="btn btn-primary btn-sm w-100 fw-semibold" :disabled="busy || failNeedsMore" @click="submit">
            <span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>I-save
          </button>
        </div></div>
      </div>

      <div class="col-12 col-lg-8">
        <div class="card border-0 shadow-sm"><div class="card-body p-0">
          <div class="d-flex gap-2 p-2 border-bottom align-items-center">
            <select v-model="filter.result" class="form-select form-select-sm" style="width: auto;" @change="filter.page = 1; load()">
              <option value="">Lahat</option><option value="PASS">Pass</option><option value="FAIL">Fail</option>
            </select>
            <button class="btn btn-outline-success btn-sm ms-auto" :disabled="!data?.rows.length" @click="csv"><i class="bi bi-filetype-csv me-1"></i>CSV</button>
          </div>
          <div v-if="!data" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
          <div v-else-if="!data.rows.length" class="text-center text-muted small py-5">Wala pang naitalang check.</div>
          <div v-else class="table-responsive">
            <table class="table table-sm align-middle mb-0 small">
              <thead class="table-light"><tr><th>Kailan</th><th>Cylinder</th><th>Uri</th><th>Resulta</th><th>Note</th><th>Sino</th></tr></thead>
              <tbody>
                <tr v-for="r in data.rows" :key="r._id" :class="{ 'table-danger': r.result === 'FAIL' }">
                  <td class="text-nowrap">{{ fmt(r.at) }}</td>
                  <td>{{ [r.brand, r.size].filter(Boolean).join(" ") || "—" }}<div v-if="r.serialNo" class="text-muted" style="font-size: 0.7rem;">#{{ r.serialNo }}</div></td>
                  <td>{{ CHECK[r.checkType] }}</td>
                  <td><span class="badge" :class="r.result === 'PASS' ? 'text-bg-success' : 'text-bg-danger'">{{ r.result }}</span>
                    <div v-if="r.action" style="font-size: 0.7rem;">{{ ACTION[r.action] }}</div></td>
                  <td class="text-muted">{{ r.note }}</td>
                  <td>{{ r.username }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <div v-if="data && data.pages > 1" class="d-flex justify-content-end gap-1 p-2 border-top">
            <button class="btn btn-sm btn-outline-secondary" :disabled="filter.page <= 1" @click="filter.page--; load()">‹</button>
            <button class="btn btn-sm btn-outline-secondary" :disabled="filter.page >= data.pages" @click="filter.page++; load()">›</button>
          </div>
        </div></div>
      </div>
    </div>
  </div>
</template>
