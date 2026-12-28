<script setup>
import { ref, computed, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import ReceiptModal from "../../components/ReceiptModal.vue";
import AppModal from "../../components/AppModal.vue";
import PosView from "./PosView.vue";
import SearchBox from "../../components/SearchBox.vue";
import { matches } from "../../utils/search.js";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";
import { LINE_LABEL, PAY_LABEL, saleNoLabel, splitSummary } from "../../utils/receipt.js";

// Listahan ng benta kada business day. STAFF: ngayong araw lang. ADMIN: kahit anong araw.
// Ang VOIDED ay hindi nawawala — nakalista kasama ang dahilan at kung sino.
const auth = useAuthStore();
const today = businessDay();
const day = ref(today);
const status = ref("");
const data = ref(null);
const loading = ref(true);
const error = ref("");
const flash = ref("");
// I-edit = dito mismo sa Sales Record (POS form sa loob ng modal, naka-prefill); pagka-save, papalitan ang benta (void + bago)
const editTarget = ref(null);
const editSale = (s) => { editTarget.value = s; editTargetNo.value = s.saleNo; };
async function onEdited(saved) {
  editTarget.value = null;
  flash.value = `Na-edit: ${saleNoLabel(editTargetNo.value)} → ${saleNoLabel(saved.saleNo)}.`;
  await load();
  selected.value = saved; // ipakita agad ang bagong resibo (pwedeng i-print)
}
const editTargetNo = ref(null);

const q = ref("");
const cashier = ref("");
const cashiers = computed(() => [...new Set((data.value?.sales || []).map((s) => s.createdByName).filter(Boolean))].sort());
const all = computed(() => data.value?.sales || []);
const sales = computed(() => all.value.filter((s) =>
  (!status.value || s.status === status.value) && (!cashier.value || s.createdByName === cashier.value) && matches(q.value, s.customerName)));
const filtering = computed(() => !!(q.value.trim() || cashier.value || status.value));
const shownTotal = computed(() => sales.value.filter((s) => s.status !== "VOIDED").reduce((t, s) => t + Math.round(s.chargesTotal * 100), 0) / 100);
const clearFilters = () => { q.value = ""; cashier.value = ""; status.value = ""; };
const time = (d) => new Date(d).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
// Bawat item ng order = sariling row (iisang #). Halaga = gas/set + swap fee + deposit + downpayment − refund.
const isAccLine = (l) => l.lineType === "ACCESSORY";
const lineAmount = (l) => (Math.round((l.lineTotal || 0) * 100) + Math.round((l.swapFeeTotal || 0) * 100) + Math.round((l.depositTotal || 0) * 100)
  + Math.round((l.installment?.downpayment || 0) * 100) - Math.round((l.refundTotal || 0) * 100)) / 100;
const lineNote = (l) => [
  l.lineType === "SWAP" && l.emptyBrand ? `empty: ${l.emptyBrand}` : "",
  l.swapFeeTotal > 0 ? `+${formatPeso(l.swapFeeTotal)} swap fee` : "",
  l.depositTotal > 0 ? `+${formatPeso(l.depositTotal)} deposit` : l.lineType === "BORROW" ? "walang deposit" : "",
  l.installment?.downpayment > 0 ? `+${formatPeso(l.installment.downpayment)} downpayment` : "",
  l.lineType === "RETURN" ? `${l.returnCondition === "FULL" ? "puno" : "empty"} · refund ${formatPeso(l.refundTotal || 0)}` : "",
  l.priceOverridden ? `list ${formatPeso(l.listPrice)}${l.customerDiscount > 0 ? " · discount ng customer" : ""}` : "",
].filter(Boolean).join(" · ");

async function load() {
  loading.value = true;
  error.value = "";
  try {
    data.value = (await api.get("/sales", { params: { day: day.value } })).data;
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}

const selected = ref(null);
const canVoid = (s) => s && s.status === "ACTIVE" && (auth.isAdmin || s.businessDay === today);
// Edit: kapareho ng Void, maliban sa delivery na benta
const canEdit = (s) => canVoid(s) && !s.delivery?.isDelivery;
// Print icon → resibo (preview + RawBT/USB at lapad ng papel). Walang nangyayari sa pag-click ng row.

// ===== Void =====
const voidTarget = ref(null);
const voidReason = ref("");
const voidErr = ref("");
const voidBusy = ref(false);
function askVoid(s) {
  voidTarget.value = s;
  voidReason.value = "";
  voidErr.value = "";
}
async function doVoid() {
  voidErr.value = "";
  voidBusy.value = true;
  try {
    const { data: v } = await api.post(`/sales/${voidTarget.value._id}/void`, { reason: voidReason.value });
    flash.value = `Na-void ang benta ${saleNoLabel(v.saleNo)}.`;
    voidTarget.value = null;
    selected.value = null;
    await load();
  } catch (e) {
    voidErr.value = errMsg(e, "Hindi ma-void.");
  } finally {
    voidBusy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-receipt-cutoff me-2 text-primary"></i>Sales Record</h5>
        <small class="text-muted">Business day {{ data?.day || day }} (3:00 AM – 3:00 AM)</small>
      </div>
      <div class="d-flex flex-wrap gap-2 align-items-center sales-filters">
        <input v-if="auth.isAdmin" v-model="day" type="date" :max="today" class="form-control form-control-sm" style="width: 150px;" aria-label="Petsa" @change="load" />
        <select v-model="status" class="form-select form-select-sm" style="width: 120px;" aria-label="Status">
          <option value="">Lahat</option>
          <option value="ACTIVE">Active</option>
          <option value="VOIDED">Voided</option>
        </select>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>

    <div v-if="data" class="row g-2 mb-3">
      <div class="col-6 col-lg-3">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Benta ({{ data.summary.count }})</small>
          <div class="fs-5 fw-bold">{{ formatPeso(data.summary.chargesTotal) }}</div>
          <small v-if="data.summary.voided" class="text-danger">{{ data.summary.voided }} voided</small>
        </div></div>
      </div>
      <div class="col-6 col-lg-3">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Natanggap na bayad</small>
          <div class="fs-5 fw-bold text-success">{{ formatPeso(data.summary.amountPaid) }}</div>
          <small v-if="data.summary.cashRefund" class="text-muted">Refund na cash: {{ formatPeso(data.summary.cashRefund) }}</small>
        </div></div>
      </div>
      <div class="col-6 col-lg-3">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Bagong utang</small>
          <div class="fs-5 fw-bold text-danger">{{ formatPeso(data.summary.balanceDue) }}</div>
        </div></div>
      </div>
      <div class="col-6 col-lg-3">
        <div class="card border-0 shadow-sm h-100"><div class="card-body py-2">
          <small class="text-muted fw-semibold">Dami (cylinders)</small>
          <div class="small">
            <span v-for="(q, k) in data.summary.qty" :key="k" v-show="q" class="me-2">{{ LINE_LABEL[k] }} <strong>{{ q }}</strong></span>
          </div>
        </div></div>
      </div>
    </div>

    <div class="card border-0 shadow-sm">
      <div class="card-body p-0">
        <div v-if="all.length" class="d-flex flex-wrap gap-2 align-items-center px-3 py-2 border-bottom">
          <SearchBox id="salesSearch" v-model="q" placeholder="Pangalan ng customer..." label="Hanapin ang customer" />
          <select v-model="cashier" class="form-select form-select-sm" style="width: auto; min-width: 160px;" aria-label="Recorded by">
            <option value="">Lahat ng nag-record</option>
            <option v-for="c in cashiers" :key="c" :value="c">{{ c }}</option>
          </select>
          <button v-if="filtering" class="btn btn-sm btn-outline-secondary" @click="clearFilters"><i class="bi bi-x-circle me-1"></i>Clear</button>
          <small class="ms-auto text-muted">
            <template v-if="filtering">{{ sales.length }} sa {{ all.length }} · <strong class="text-dark">{{ formatPeso(shownTotal) }}</strong></template>
            <template v-else>{{ all.length }} benta</template>
          </small>
        </div>
        <div v-if="loading" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
        <div v-else-if="!all.length" class="text-center text-muted py-5 small">Walang benta.</div>
        <div v-else-if="!sales.length" class="text-center text-muted py-5 small">Walang tugma sa search/filter. <button class="btn btn-link btn-sm p-0 align-baseline" @click="clearFilters">I-clear</button></div>
        <div v-else class="table-responsive">
          <table class="table align-middle mb-0 small sales-table">
            <thead class="table-light">
              <tr>
                <th>#</th><th>Oras</th><th>Customer</th><th>Item</th><th>Uri</th><th class="text-end">Qty</th><th class="text-end">Presyo</th><th class="text-end">Halaga</th>
                <th class="text-end">Kabuuan</th><th>Bayad</th><th>Recorded by</th><th class="text-center">Actions</th>
              </tr>
            </thead>
            <tbody v-for="(s, si) in sales" :key="s._id" class="sale-group" :class="{ 'sale-alt': si % 2, 'sale-voided': s.status === 'VOIDED' }">
              <tr v-for="(l, li) in s.lines" :key="li">
                <template v-if="li === 0">
                  <td :rowspan="s.lines.length" class="text-nowrap fw-semibold">{{ saleNoLabel(s.saleNo) }}</td>
                  <td :rowspan="s.lines.length" class="text-nowrap">{{ time(s.saleDate) }}</td>
                  <td :rowspan="s.lines.length">{{ s.customerName }}</td>
                </template>
                <td class="text-nowrap">
                  <span class="badge me-1" :class="isAccLine(l) ? 'text-bg-secondary' : 'text-bg-primary'">{{ isAccLine(l) ? "Accessory" : "Tangke" }}</span>{{ l.brand }} {{ l.size }}
                </td>
                <td><span class="badge text-bg-light border">{{ LINE_LABEL[l.lineType] }}</span><div v-if="lineNote(l)" class="text-muted line-note">{{ lineNote(l) }}</div></td>
                <td class="text-end">{{ l.qty }}</td>
                <td class="text-end text-nowrap">{{ l.lineType === "RETURN" ? "—" : formatPeso(l.unitPrice) }}</td>
                <td class="text-end text-nowrap" :class="{ 'text-success': lineAmount(l) < 0 }">{{ lineAmount(l) < 0 ? `−${formatPeso(-lineAmount(l))}` : formatPeso(lineAmount(l)) }}</td>
                <template v-if="li === 0">
                  <td :rowspan="s.lines.length" class="text-end fw-semibold text-nowrap">
                    {{ formatPeso(s.chargesTotal) }}
                    <div v-if="s.discount > 0" class="text-muted line-note fw-normal">−{{ formatPeso(s.discount) }} discount</div>
                    <div v-if="s.deliveryFee > 0" class="text-muted line-note fw-normal">+{{ formatPeso(s.deliveryFee) }} delivery</div>
                  </td>
                  <td :rowspan="s.lines.length">
                    <span v-if="s.status === 'VOIDED' && s.replacedByNo" class="badge text-bg-secondary" :title="`Pinalitan ng ${saleNoLabel(s.replacedByNo)}`">NA-EDIT → {{ saleNoLabel(s.replacedByNo) }}</span>
                    <span v-else-if="s.status === 'VOIDED'" class="badge text-bg-danger">VOIDED</span>
                    <span v-else class="badge" :class="s.paymentStatus === 'PAID' ? 'text-bg-success' : 'text-bg-warning'">{{ PAY_LABEL[s.paymentStatus] }}</span>
                    <div v-if="splitSummary(s)" class="text-muted line-note mt-1">{{ splitSummary(s) }}</div>
                    <i v-if="s.delivery?.isDelivery" class="bi bi-truck text-primary ms-1" :title="`Delivery: ${s.delivery.status}`"></i>
                    <i v-if="s.stockCorrected" class="bi bi-exclamation-diamond text-info ms-1" title="Nabenta nang kulang ang stock sa system"></i>
                    <span v-if="s.replacesNo" class="badge text-bg-info ms-1" :title="`Kapalit ng ${saleNoLabel(s.replacesNo)}${s.editReason ? ': ' + s.editReason : ''}`"><i class="bi bi-pencil-square me-1"></i>Edit</span>
                    <span v-if="s.backdated" class="badge text-bg-warning ms-1" :title="s.encodedAt ? `In-encode noong ${new Date(s.encodedAt).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })}` : ''">Backdated</span>
                  </td>
                  <td :rowspan="s.lines.length">{{ s.createdByName }}</td>
                  <td :rowspan="s.lines.length" class="text-center text-nowrap">
                    <button v-if="canEdit(s)" type="button" class="btn btn-sm btn-link px-1 py-0 text-primary" title="I-edit" :aria-label="`I-edit ang ${saleNoLabel(s.saleNo)}`" @click="editSale(s)"><i class="bi bi-pencil-square"></i></button>
                    <button v-if="canVoid(s)" type="button" class="btn btn-sm btn-link px-1 py-0 text-danger" title="Void" :aria-label="`I-void ang ${saleNoLabel(s.saleNo)}`" @click="askVoid(s)"><i class="bi bi-x-octagon"></i></button>
                    <button type="button" class="btn btn-sm btn-link px-1 py-0 text-secondary" title="Print" :aria-label="`I-print ang ${saleNoLabel(s.saleNo)}`" @click="selected = s"><i class="bi bi-printer"></i></button>
                  </td>
                </template>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <ReceiptModal v-if="selected && !voidTarget && !editTarget" :sale="selected" @close="selected = null" />

    <AppModal v-if="editTarget" :title="`I-edit ang ${saleNoLabel(editTarget.saleNo)} · ${editTarget.customerName}`" icon="bi-pencil-square"
      size="modal-xl modal-fullscreen-lg-down" @close="editTarget = null">
      <PosView embedded :edit-id="String(editTarget._id)" @done="onEdited" @cancel="editTarget = null" />
    </AppModal>

    <AppModal v-if="voidTarget" :title="`Void ${saleNoLabel(voidTarget.saleNo)}`" icon="bi-x-octagon" @close="voidTarget = null">
      <div v-if="voidErr" class="alert alert-danger py-2 small">{{ voidErr }}</div>
      <p class="small mb-2">
        Ibabalik ang inventory, deposit, at utang ng benta na ito. Hindi ito mabubura — mananatili sa records na <strong>VOIDED</strong>
        at makikita ng admin.
      </p>
      <label class="form-label small fw-semibold">Dahilan *</label>
      <input v-model="voidReason" type="text" maxlength="200" class="form-control form-control-sm" placeholder="hal. Maling item / maling customer" />
      <template #footer>
        <button class="btn btn-light btn-sm" @click="voidTarget = null">Cancel</button>
        <button class="btn btn-danger btn-sm fw-semibold" :disabled="voidBusy || voidReason.trim().length < 3" @click="doVoid">
          <span v-if="voidBusy" class="spinner-border spinner-border-sm me-1"></span>Void
        </button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
/* Kada ORDER ang kulay (hindi kada row): patayin ang global na striping/hover ng row */
.sales-table td { vertical-align: top; box-shadow: none !important; --bs-table-bg: #fff; background-color: var(--bs-table-bg) !important; }
.sales-table .sale-group { border-top: 2px solid #dee2e6; }
.sales-table .sale-alt td { --bs-table-bg: #eef4fe; } /* kapareho ng zebra ng ibang table, pero kada order */
.sales-table .sale-group:hover td { --bs-table-bg: #e2ecfd; }
.sales-table .sale-voided td { opacity: 0.55; text-decoration: line-through; }
.sales-table .line-note { font-size: 0.7rem; line-height: 1.2; }
</style>
