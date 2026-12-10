<script setup>
// Giveaways (Settings → enableGiveaways): mga libreng regalo (calendar, payong, tasa…)
//   Ibinigay = sino ang nabigyan ngayong taon · Hindi pa nabibigyan · Items at stock
import { ref, reactive, computed, watch, onMounted } from "vue";
import { useRoute } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import GiveawayModal from "../../components/GiveawayModal.vue";
import { fmtBizDay } from "../../utils/tracking.js";
import { businessDay } from "../../utils/phTime.js";

const route = useRoute();
const auth = useAuthStore();
const on = computed(() => !!auth.settings.enableGiveaways);
const canStock = computed(() => auth.isAdmin || auth.enabledMenus.includes("inventory"));
const thisYear = Number(businessDay().slice(0, 4));
const YEARS = Array.from({ length: 5 }, (_, i) => thisYear - i);

const tab = ref(["given", "missing", "items"].includes(route.query.tab) ? route.query.tab : "given");
const year = ref(thisYear);
const data = ref(null);
const items = ref([]);
const loading = ref(false);
const error = ref("");
const notice = ref("");
const q = ref("");
const showVoided = ref(false);
const notify = (m) => { notice.value = m; setTimeout(() => { if (notice.value === m) notice.value = ""; }, 3500); };

async function load() {
  if (!on.value) return;
  loading.value = true;
  error.value = "";
  try {
    const [g, it] = await Promise.all([
      api.get("/giveaways", { params: { year: year.value, missing: "1", ...(showVoided.value ? { status: "ALL" } : {}) } }),
      api.get("/giveaways/items", { params: { all: "1" } }),
    ]);
    data.value = g.data;
    items.value = it.data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
watch([year, showVoided], load);
onMounted(load);

const match = (s) => !q.value || String(s || "").toLowerCase().includes(q.value.trim().toLowerCase());
const rows = computed(() => (data.value?.rows || []).filter((r) => match(r.customerName) || match(r.itemName)));
const missing = computed(() => (data.value?.missing || []).filter((m) => match(m.name) || match(m.contactNumber)));
const activeItems = computed(() => items.value.filter((i) => i.active));
const low = (i) => i.active && (i.stock <= 0 || (i.lowStockThreshold > 0 && i.stock <= i.lowStockThreshold));

// ---- magbigay
const giveTo = ref(null);
function given() { giveTo.value = null; notify("Naitala ang giveaway."); load(); }

// ---- void (ADMIN)
const voidRow = ref(null);
const voidReason = ref("");
const voidErr = ref("");
async function doVoid() {
  voidErr.value = "";
  try {
    await api.post(`/giveaways/${voidRow.value._id}/void`, { reason: voidReason.value });
    voidRow.value = null;
    notify("Na-void. Ibinalik sa stock.");
    load();
  } catch (e) { voidErr.value = errMsg(e); }
}

// ---- items
const newItem = reactive({ name: "", stock: "", lowStockThreshold: "" });
const itemErr = ref("");
async function addItem() {
  itemErr.value = "";
  try {
    await api.post("/giveaways/items", { name: newItem.name, stock: newItem.stock === "" ? 0 : Number(newItem.stock), lowStockThreshold: newItem.lowStockThreshold === "" ? 0 : Number(newItem.lowStockThreshold) });
    Object.assign(newItem, { name: "", stock: "", lowStockThreshold: "" });
    notify("Naidagdag ang item.");
    load();
  } catch (e) { itemErr.value = errMsg(e); }
}
async function toggleActive(i) {
  try { await api.put(`/giveaways/items/${i._id}`, { active: !i.active }); load(); } catch (e) { error.value = errMsg(e); }
}

const stockFor = ref(null);
const stock = reactive({ type: "RECEIVE", qty: "", note: "" });
const stockErr = ref("");
const moves = ref([]);
async function openStock(i) {
  stockFor.value = i;
  Object.assign(stock, { type: "RECEIVE", qty: "", note: "" });
  stockErr.value = "";
  moves.value = [];
  try { moves.value = (await api.get(`/giveaways/items/${i._id}/movements`)).data; } catch { /* ok */ }
}
async function saveStock() {
  stockErr.value = "";
  try {
    await api.post(`/giveaways/items/${stockFor.value._id}/stock`, { type: stock.type, qty: Number(stock.qty), note: stock.note });
    stockFor.value = null;
    notify("Na-update ang stock.");
    load();
  } catch (e) { stockErr.value = errMsg(e); }
}
const MOVE_LABEL = { RECEIVE: "Dumating", ADJUST: "Adjust", GIVE: "Ibinigay", GIVE_VOID: "Void (ibinalik)" };
const fmtAt = (d) => new Date(d).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <h5 class="fw-bold text-primary mb-0"><i class="bi bi-gift me-2"></i>Giveaways</h5>
      <div v-if="on" class="d-flex gap-2 align-items-center">
        <label class="small text-muted" for="gvYear">Taon</label>
        <select id="gvYear" v-model.number="year" class="form-select form-select-sm" style="width: 6.5rem;">
          <option v-for="y in YEARS" :key="y" :value="y">{{ y }}</option>
        </select>
      </div>
    </div>

    <div v-if="!on" class="alert alert-info small">
      Naka-off ang Giveaways. <template v-if="auth.isAdmin">I-on sa <router-link to="/settings">Settings → Giveaways</router-link>.</template><template v-else>Ipa-on sa ADMIN sa Settings.</template>
    </div>

    <template v-else>
      <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
      <div v-if="notice" class="alert alert-success py-2 small">{{ notice }}</div>

      <div class="row g-2 mb-3">
        <div class="col-6 col-md-3"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Nabigyan ({{ year }})</small>
          <div class="fs-4 fw-bold">{{ data?.summary.customers ?? "—" }}</div><small class="text-muted">customer</small>
        </div></div></div>
        <div class="col-6 col-md-3"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Hindi pa nabibigyan</small>
          <div class="fs-4 fw-bold" :class="{ 'text-warning-emphasis': data?.missing?.length }">{{ data?.missing?.length ?? "—" }}</div><small class="text-muted">customer</small>
        </div></div></div>
        <div class="col-12 col-md-6"><div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Naibigay kada item ({{ year }})</small>
          <div v-if="!data?.summary.byItem.length" class="small text-muted mt-1">Wala pa.</div>
          <div v-for="b in data?.summary.byItem || []" :key="b.item" class="d-flex justify-content-between small">
            <span>{{ b.itemName }}</span><span class="fw-semibold">{{ b.qty }} pcs · {{ b.customers }} customer</span>
          </div>
        </div></div></div>
      </div>

      <ul class="nav nav-tabs small">
        <li v-for="t in [['given', 'Ibinigay'], ['missing', 'Hindi pa nabibigyan'], ['items', 'Items at stock']]" :key="t[0]" class="nav-item">
          <button class="nav-link" :class="{ active: tab === t[0] }" @click="tab = t[0]">{{ t[1] }}</button>
        </li>
      </ul>
      <div class="card border-0 shadow-sm rounded-top-0">
        <div class="card-body">
          <div v-if="tab !== 'items'" class="d-flex flex-wrap gap-2 align-items-center mb-2">
            <input v-model="q" type="search" class="form-control form-control-sm" style="max-width: 18rem;" placeholder="Hanapin (customer o item)…" aria-label="Hanapin" />
            <div v-if="tab === 'given'" class="form-check form-switch small mb-0">
              <input id="gvVoided" v-model="showVoided" class="form-check-input" type="checkbox" />
              <label class="form-check-label" for="gvVoided">Ipakita ang na-void</label>
            </div>
            <span v-if="loading" class="spinner-border spinner-border-sm text-muted"></span>
          </div>

          <!-- Ibinigay -->
          <template v-if="tab === 'given'">
            <div v-if="!rows.length" class="text-center text-muted small py-4">Wala pang naibigay na giveaway sa {{ year }}.</div>
            <div v-else class="table-responsive">
              <table class="table table-sm align-middle small mb-0">
                <thead class="table-light"><tr><th>Petsa</th><th>Customer</th><th>Item</th><th class="text-end">Dami</th><th>Note</th><th>Nagtala</th><th></th></tr></thead>
                <tbody>
                  <tr v-for="r in rows" :key="r._id" :class="{ 'text-decoration-line-through text-muted': r.status === 'VOIDED' }">
                    <td class="text-nowrap">{{ fmtBizDay(r.day, true) }}</td>
                    <td><router-link :to="`/customers/${r.customer}`">{{ r.customerName }}</router-link></td>
                    <td>{{ r.itemName }}</td>
                    <td class="text-end">{{ r.qty }}</td>
                    <td class="text-muted">{{ r.note }}<template v-if="r.saleNo"> <span class="badge text-bg-light border">Benta #{{ String(r.saleNo).padStart(6, "0") }}</span></template><template v-if="r.status === 'VOIDED'"> · Void: {{ r.voidReason }}</template></td>
                    <td class="text-muted">{{ r.byName }}</td>
                    <td class="text-end"><button v-if="auth.isAdmin && r.status === 'ACTIVE'" class="btn btn-link btn-sm text-danger p-0" @click="voidRow = r; voidReason = ''; voidErr = ''">Void</button></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>

          <!-- Hindi pa nabibigyan -->
          <template v-if="tab === 'missing'">
            <div v-if="!missing.length" class="text-center text-muted small py-4">Nabigyan na ang lahat ng customer sa {{ year }}.</div>
            <div v-else class="table-responsive">
              <table class="table table-sm align-middle small mb-0">
                <thead class="table-light"><tr><th>Customer</th><th>Contact</th><th></th></tr></thead>
                <tbody>
                  <tr v-for="m in missing" :key="m._id">
                    <td><router-link :to="`/customers/${m._id}`">{{ m.name }}</router-link></td>
                    <td class="text-muted">{{ m.contactNumber || "—" }}</td>
                    <td class="text-end"><button v-if="year === thisYear" class="btn btn-outline-success btn-sm py-0" @click="giveTo = m"><i class="bi bi-gift me-1"></i>Bigyan</button></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </template>

          <!-- Items at stock -->
          <template v-if="tab === 'items'">
            <div v-if="canStock" class="row g-2 align-items-end border rounded-3 p-2 mx-0 mb-3">
              <div class="col-12 col-md-5">
                <label class="form-label small mb-0 text-muted" for="niName">Bagong item</label>
                <input id="niName" v-model="newItem.name" type="text" maxlength="60" class="form-control form-control-sm" placeholder="hal. Calendar 2027, Payong, Tasa" />
              </div>
              <div class="col-6 col-md-2">
                <label class="form-label small mb-0 text-muted" for="niStock">Stock</label>
                <input id="niStock" v-model="newItem.stock" type="number" min="0" class="form-control form-control-sm" placeholder="0" />
              </div>
              <div class="col-6 col-md-2">
                <label class="form-label small mb-0 text-muted" for="niLow">Low-stock alert</label>
                <input id="niLow" v-model="newItem.lowStockThreshold" type="number" min="0" class="form-control form-control-sm" placeholder="0 = wala" />
              </div>
              <div class="col-12 col-md-3"><button class="btn btn-primary btn-sm w-100" :disabled="!newItem.name.trim()" @click="addItem"><i class="bi bi-plus-lg me-1"></i>Idagdag</button></div>
              <div v-if="itemErr" class="col-12"><div class="alert alert-danger py-1 small mb-0">{{ itemErr }}</div></div>
            </div>
            <div v-if="!items.length" class="text-center text-muted small py-4">Wala pang giveaway item.</div>
            <div v-else class="table-responsive">
              <table class="table table-sm align-middle small mb-0">
                <thead class="table-light"><tr><th>Item</th><th class="text-end">Stock</th><th class="text-end">Naibigay ({{ year }})</th><th></th></tr></thead>
                <tbody>
                  <tr v-for="i in items" :key="i._id" :class="{ 'text-muted': !i.active }">
                    <td>{{ i.name }} <span v-if="!i.active" class="badge text-bg-secondary">Archived</span></td>
                    <td class="text-end fw-semibold" :class="{ 'text-danger': low(i) }">{{ i.stock }}<i v-if="low(i)" class="bi bi-exclamation-triangle ms-1" title="Mababa ang stock"></i></td>
                    <td class="text-end">{{ data?.summary.byItem.find((b) => b.item === i._id)?.qty || 0 }}</td>
                    <td class="text-end text-nowrap">
                      <template v-if="canStock">
                        <button v-if="i.active" class="btn btn-outline-primary btn-sm py-0 me-1" @click="openStock(i)">Stock</button>
                        <button class="btn btn-link btn-sm p-0" @click="toggleActive(i)">{{ i.active ? "Archive" : "Ibalik" }}</button>
                      </template>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="small text-muted mt-2">Walang presyo at walang cost ang giveaways, kaya hindi ito kasama sa benta, kita, kaha o reports. Ang pagbigay ay sa detalye ng customer, sa resibo ng benta, o sa tab na "Hindi pa nabibigyan".</div>
          </template>
        </div>
      </div>
    </template>

    <GiveawayModal v-if="giveTo" :customer-id="giveTo._id" :customer-name="giveTo.name" @close="giveTo = null" @done="given" />

    <AppModal v-if="voidRow" title="I-void ang giveaway" icon="bi-x-octagon" @close="voidRow = null">
      <div class="small mb-2">{{ voidRow.itemName }} ×{{ voidRow.qty }} kay <b>{{ voidRow.customerName }}</b> ({{ fmtBizDay(voidRow.day, true) }}). Ibabalik sa stock.</div>
      <label class="form-label small fw-semibold" for="gvVoidWhy">Dahilan</label>
      <input id="gvVoidWhy" v-model="voidReason" type="text" maxlength="200" class="form-control form-control-sm" />
      <div v-if="voidErr" class="alert alert-danger py-2 small mt-2 mb-0">{{ voidErr }}</div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="voidRow = null">Cancel</button>
        <button class="btn btn-danger btn-sm" :disabled="!voidReason.trim()" @click="doVoid">Void</button>
      </template>
    </AppModal>

    <AppModal v-if="stockFor" :title="`Stock · ${stockFor.name}`" icon="bi-box-seam" @close="stockFor = null">
      <div class="small mb-2">Kasalukuyang stock: <b>{{ stockFor.stock }}</b></div>
      <div class="btn-group btn-group-sm mb-2" role="group" aria-label="Uri">
        <button type="button" class="btn" :class="stock.type === 'RECEIVE' ? 'btn-primary' : 'btn-outline-primary'" @click="stock.type = 'RECEIVE'">Dumating (+)</button>
        <button type="button" class="btn" :class="stock.type === 'ADJUST' ? 'btn-primary' : 'btn-outline-primary'" @click="stock.type = 'ADJUST'">Adjust (+/−)</button>
      </div>
      <div class="row g-2">
        <div class="col-4">
          <label class="form-label small mb-0 text-muted" for="stQty">Dami</label>
          <input id="stQty" v-model="stock.qty" type="number" :min="stock.type === 'RECEIVE' ? 1 : undefined" class="form-control form-control-sm" :placeholder="stock.type === 'ADJUST' ? 'hal. -2' : '0'" />
        </div>
        <div class="col-8">
          <label class="form-label small mb-0 text-muted" for="stNote">{{ stock.type === "ADJUST" ? "Dahilan (kailangan)" : "Note (optional)" }}</label>
          <input id="stNote" v-model="stock.note" type="text" maxlength="200" class="form-control form-control-sm" />
        </div>
      </div>
      <div v-if="stockErr" class="alert alert-danger py-2 small mt-2 mb-0">{{ stockErr }}</div>
      <div v-if="moves.length" class="mt-3">
        <div class="small fw-semibold mb-1">Galaw ng stock</div>
        <div class="table-responsive" style="max-height: 14rem;">
          <table class="table table-sm small mb-0">
            <tbody>
              <tr v-for="m in moves" :key="m._id">
                <td class="text-nowrap text-muted">{{ fmtAt(m.at) }}</td>
                <td>{{ MOVE_LABEL[m.type] }}<template v-if="m.customerName"> · {{ m.customerName }}</template><span v-if="m.note" class="text-muted"> · {{ m.note }}</span></td>
                <td class="text-end" :class="m.delta < 0 ? 'text-danger' : 'text-success'">{{ m.delta > 0 ? "+" : "" }}{{ m.delta }}</td>
                <td class="text-end text-muted">{{ m.after }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="stockFor = null">Cancel</button>
        <button class="btn btn-primary btn-sm" :disabled="!Number(stock.qty)" @click="saveStock">I-save</button>
      </template>
    </AppModal>
  </div>
</template>
