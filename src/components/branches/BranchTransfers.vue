<script setup>
// Multi-branch Phase 2: lipat ng stock (FULL/EMPTY) mula sa isang branch papunta sa iba.
import { ref, reactive, computed, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";

const props = defineProps({ info: { type: Object, required: true } });
const OPEN = ["ACTIVE", "TRIAL", "EXPIRED"];
const tenants = computed(() => [
  { id: props.info.main.id, businessName: `★ ${props.info.main.businessName}`, status: props.info.main.status },
  ...props.info.branches.map((b) => ({ id: b.id, businessName: b.businessName, status: b.status })),
].filter((x) => OPEN.includes(x.status)));
const nameOf = (id) => tenants.value.find((x) => x.id === id)?.businessName || "";

const form = reactive({ fromId: props.info.current, toId: "", note: "" });
const fromStock = ref([]);
const toStock = ref([]);
const qty = reactive({});
const error = ref("");
const notice = ref("");
const saving = ref(false);
const history = ref([]);

const key = (x) => `${x.brand}|${x.size}`.toLowerCase();
const toMap = computed(() => new Map(toStock.value.map((x) => [key(x), x])));
const lines = computed(() => fromStock.value
  .map((x) => ({ ...x, q: qty[x.productId] || { full: 0, empty: 0 } }))
  .filter((x) => (Number(x.q.full) || 0) > 0 || (Number(x.q.empty) || 0) > 0));
const overs = computed(() => lines.value.filter((x) => Number(x.q.full || 0) > x.full || Number(x.q.empty || 0) > x.empty));

async function loadStock(id, target) {
  if (!id) { target.value = []; return; }
  target.value = (await api.get("/branches/transfers/stock", { params: { branchId: id } })).data.items;
}
async function loadHistory() {
  history.value = (await api.get("/branches/transfers", { params: { limit: 50 } })).data.rows;
}
function pickDefaultTo() {
  if (!form.toId || form.toId === form.fromId) form.toId = tenants.value.find((x) => x.id !== form.fromId)?.id || "";
}
watch(() => form.fromId, async (id) => {
  pickDefaultTo();
  for (const k of Object.keys(qty)) delete qty[k];
  try { await loadStock(id, fromStock); } catch (e) { error.value = errMsg(e); }
});
watch(() => form.toId, async (id) => { try { await loadStock(id, toStock); } catch (e) { error.value = errMsg(e); } });
onMounted(async () => {
  pickDefaultTo();
  try { await Promise.all([loadStock(form.fromId, fromStock), loadStock(form.toId, toStock), loadHistory()]); } catch (e) { error.value = errMsg(e); }
});
const ensureQ = (id) => (qty[id] ||= { full: "", empty: "" });

async function submit() {
  error.value = "";
  notice.value = "";
  const sum = lines.value.map((x) => `${x.brand} ${x.size}: ${Number(x.q.full) || 0} full, ${Number(x.q.empty) || 0} empty`).join("\n");
  if (!confirm(`Ilipat mula sa ${nameOf(form.fromId)} papunta sa ${nameOf(form.toId)}?\n\n${sum}`)) return;
  saving.value = true;
  try {
    const { data } = await api.post("/branches/transfers", {
      fromId: form.fromId, toId: form.toId, note: form.note,
      items: lines.value.map((x) => ({ productId: x.productId, full: Number(x.q.full) || 0, empty: Number(x.q.empty) || 0 })),
    });
    notice.value = `Nailipat (#${data.transferNo}).` + (data.items.some((i) => i.createdProduct) ? " Ginawa ang produktong wala pa sa patutunguhan (kopya ng presyo)." : "");
    for (const k of Object.keys(qty)) delete qty[k];
    form.note = "";
    await Promise.all([loadStock(form.fromId, fromStock), loadStock(form.toId, toStock), loadHistory()]);
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    saving.value = false;
  }
}
async function voidOne(r) {
  const reason = prompt(`Dahilan ng pag-void ng lipat #${r.transferNo}? (ibabalik ang stock sa ${r.fromName})`, "");
  if (!reason) return;
  error.value = "";
  try {
    await api.post(`/branches/transfers/${r._id}/void`, { reason });
    notice.value = `Na-void ang lipat #${r.transferNo}.`;
    await Promise.all([loadStock(form.fromId, fromStock), loadStock(form.toId, toStock), loadHistory()]);
  } catch (e) { error.value = errMsg(e); }
}
const fmtAt = (d) => new Date(d).toLocaleString("en-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
const itemText = (i) => `${i.brand} ${i.size}: ${[i.full ? `${i.full} full` : "", i.empty ? `${i.empty} empty` : ""].filter(Boolean).join(", ")}`;
</script>

<template>
  <div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="notice" class="alert alert-success py-2 small">{{ notice }}</div>
    <div class="row g-2 align-items-end mb-3">
      <div class="col-12 col-md-4">
        <label class="form-label small mb-0" for="trFrom">Mula sa</label>
        <select id="trFrom" v-model="form.fromId" class="form-select form-select-sm"><option v-for="x in tenants" :key="x.id" :value="x.id">{{ x.businessName }}</option></select>
      </div>
      <div class="col-auto pb-1 d-none d-md-block"><i class="bi bi-arrow-right"></i></div>
      <div class="col-12 col-md-4">
        <label class="form-label small mb-0" for="trTo">Papunta sa</label>
        <select id="trTo" v-model="form.toId" class="form-select form-select-sm"><option v-for="x in tenants.filter((t) => t.id !== form.fromId)" :key="x.id" :value="x.id">{{ x.businessName }}</option></select>
      </div>
    </div>
    <div class="table-responsive">
      <table class="table table-sm align-middle small mb-2">
        <thead class="table-light">
          <tr><th>Tangke / item</th><th class="text-center">Stock dito<br><span class="fw-normal text-muted">Full / Empty</span></th><th class="text-center">Sa patutunguhan<br><span class="fw-normal text-muted">Full / Empty</span></th><th style="width: 6rem;">Full na ililipat</th><th style="width: 6rem;">Empty na ililipat</th></tr>
        </thead>
        <tbody>
          <tr v-for="x in fromStock" :key="x.productId">
            <td class="fw-semibold">{{ x.brand }} {{ x.size }}</td>
            <td class="text-center">{{ x.full }} <span class="text-muted">/ {{ x.kind === "ACCESSORY" ? "—" : x.empty }}</span></td>
            <td class="text-center"><template v-if="toMap.get(key(x))">{{ toMap.get(key(x)).full }} <span class="text-muted">/ {{ x.kind === "ACCESSORY" ? "—" : toMap.get(key(x)).empty }}</span></template><span v-else class="text-muted">wala pa</span></td>
            <td><input v-model="ensureQ(x.productId).full" type="number" min="0" :max="x.full" class="form-control form-control-sm" :aria-label="`Full ${x.brand} ${x.size}`" /></td>
            <td><input v-if="x.kind !== 'ACCESSORY'" v-model="ensureQ(x.productId).empty" type="number" min="0" :max="x.empty" class="form-control form-control-sm" :aria-label="`Empty ${x.brand} ${x.size}`" /></td>
          </tr>
          <tr v-if="!fromStock.length"><td colspan="5" class="text-muted text-center">Walang produkto.</td></tr>
        </tbody>
      </table>
    </div>
    <div v-if="overs.length" class="small text-danger mb-2">Lampas sa stock: {{ overs.map((x) => `${x.brand} ${x.size}`).join(", ") }}</div>
    <div class="d-flex flex-wrap gap-2 align-items-center mb-4">
      <input v-model="form.note" type="text" maxlength="200" class="form-control form-control-sm" style="max-width: 22rem;" placeholder="Note (optional), hal. pang-weekend na stock" aria-label="Note" />
      <button class="btn btn-primary btn-sm" :disabled="saving || !lines.length || !form.toId || overs.length > 0" @click="submit"><i class="bi bi-truck me-1"></i>Ilipat</button>
      <span class="small text-muted">Agad na mababawas dito at madadagdag sa patutunguhan. Ang puhunan ng FULL ay isinasama sa average ng patutunguhan.</span>
    </div>

    <div class="fw-semibold small mb-2">Mga huling lipat</div>
    <div v-if="!history.length" class="text-muted small">Wala pa.</div>
    <div v-else class="table-responsive">
      <table class="table table-sm align-middle small mb-0">
        <thead class="table-light"><tr><th>#</th><th>Petsa</th><th>Mula → Papunta</th><th>Mga item</th><th>Gumawa</th><th></th></tr></thead>
        <tbody>
          <tr v-for="r in history" :key="r._id" :class="{ 'text-muted text-decoration-line-through': r.status === 'VOIDED' }">
            <td>{{ r.transferNo }}</td>
            <td class="text-nowrap">{{ fmtAt(r.at) }}</td>
            <td>{{ r.fromName }} → {{ r.toName }}<div v-if="r.note" class="text-muted">{{ r.note }}</div></td>
            <td><div v-for="(i, n) in r.items" :key="n">{{ itemText(i) }}</div></td>
            <td>{{ r.byName }}</td>
            <td class="text-end">
              <button v-if="r.status === 'DONE'" class="btn btn-link btn-sm text-danger p-0" @click="voidOne(r)">Void</button>
              <span v-else class="badge text-bg-danger" :title="r.voidReason">VOID</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
