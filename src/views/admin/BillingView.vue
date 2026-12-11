<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { formatPeso } from "../../composables/useMoney.js";

// Billing & Subscription (gaya ng WRS BillingView): plan, hanggang kailan bayad,
// GCash info, i-submit ang bayad (ADMIN), at payment history.
const auth = useAuthStore();
const info = ref(null);
const loading = ref(true);
const error = ref("");
const success = ref("");
const submitting = ref(false);
const todayPH = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const form = reactive({ referenceNumber: "", amount: "", paymentDate: todayPH(), periodCovered: "" });

const STATUS_CLS = { ACTIVE: "bg-success", TRIAL: "bg-info", SUSPENDED: "bg-danger", EXPIRED: "bg-danger", PENDING: "bg-warning text-dark" };
const PAY_CLS = { PENDING: "bg-warning text-dark", VERIFIED: "bg-success", REJECTED: "bg-danger" };
const fmtDT = (d) => (d ? new Date(d).toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" }) : "—");

const daysLeftText = computed(() => {
  const d = info.value?.daysLeft;
  if (d === null || d === undefined) return "";
  if (d < 0) return `Expired ${-d} araw na`;
  if (d === 0) return "Huling araw ngayon";
  return `${d} araw pa`;
});
const daysLeftClass = computed(() => {
  const d = info.value?.daysLeft;
  return d === null || d === undefined ? "" : d < 0 ? "text-danger" : d <= 3 ? "text-warning-emphasis" : "text-success";
});
const hasPending = computed(() => (info.value?.payments || []).some((p) => p.status === "PENDING"));

async function load() {
  loading.value = true;
  error.value = "";
  try {
    info.value = (await api.get("/billing")).data;
    const due = info.value.branchBilling?.amountDue ?? info.value.monthlyFee;
    if (!form.amount && due) form.amount = due;
    // Na-verify na ang bayad habang nakabukas ang page → buksan ulit ang app
    if (!info.value.locked && auth.billingLocked) auth.setBillingLocked(false);
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}

async function submitPayment() {
  error.value = "";
  success.value = "";
  submitting.value = true;
  try {
    await api.post("/billing/payments", { ...form });
    success.value = "Naipasa ang bayad. Hintayin ang verification ng admin — awtomatikong mabubuksan ang app pagka-verify.";
    Object.assign(form, { referenceNumber: "", periodCovered: "", paymentDate: todayPH() });
    await load();
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    submitting.value = false;
  }
}

async function copyNumber() {
  try { await navigator.clipboard.writeText(info.value.gcashNumber); success.value = "Nakopya ang GCash number."; } catch { /* ok */ }
}

onMounted(load);
</script>

<template>
  <div>
    <h5 class="fw-bold text-primary mb-4"><i class="bi bi-cash-coin me-2"></i>Billing &amp; Subscription</h5>

    <!-- Billing lock notice -->
    <div v-if="info?.locked" class="alert alert-danger border-0 shadow-sm rounded-4 mb-3">
      <div class="d-flex align-items-start gap-2">
        <i class="bi bi-lock-fill fs-5 mt-1"></i>
        <div>
          <div class="fw-bold mb-1">Naka-lock ang account — expired na ang subscription.</div>
          <div class="small">
            Billing page lang ang mabubuksan hangga't hindi pa na-verify ang bayad.
            <template v-if="auth.isAdmin">Mag-submit ng GCash payment sa ibaba, tapos hintayin ang kumpirmasyon.</template>
            <template v-else>Sabihan ang may-ari (Admin) na magbayad.</template>
            Awtomatikong mabubuksan ulit ang app pagka-verify.
          </div>
        </div>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="success" class="alert alert-success py-2 small">{{ success }}</div>

    <div v-if="loading" class="text-center py-4"><span class="spinner-border text-primary"></span></div>

    <template v-else-if="info">
      <!-- Status Summary -->
      <div class="card shadow-sm border-0 rounded-4 mb-3">
        <div class="card-body">
          <div class="row g-3 text-center text-md-start">
            <div class="col-6 col-md-3">
              <div class="text-muted small">Plan</div>
              <div class="fw-bold">{{ info.plan || "—" }}</div>
            </div>
            <div class="col-6 col-md-3">
              <div class="text-muted small">Status</div>
              <span :class="['badge', STATUS_CLS[info.status] || 'bg-secondary']">{{ info.status || "—" }}</span>
            </div>
            <div class="col-6 col-md-3">
              <div class="text-muted small">Bayad hanggang</div>
              <div class="fw-semibold">{{ info.subscriptionEndDate || "—" }}</div>
              <div class="small fw-semibold" :class="daysLeftClass">{{ daysLeftText }}</div>
            </div>
            <div class="col-6 col-md-3">
              <div class="text-muted small">Buwanang bayad</div>
              <div class="fw-bold fs-5 text-primary">{{ (info.branchBilling?.amountDue ?? info.monthlyFee) ? formatPeso(info.branchBilling?.amountDue ?? info.monthlyFee) : "—" }}</div>
            </div>
          </div>
          <!-- Multi-branch: hati ng bayad -->
          <div v-if="info.branchBilling" class="border-top mt-3 pt-2 small">
            <div v-if="info.isBranch" class="text-muted mb-1"><i class="bi bi-diagram-3 me-1"></i>Iisang bayarin ito ng <b>{{ info.mainName }}</b> at lahat ng branch nito.</div>
            <div class="d-flex justify-content-between" style="max-width: 28rem;"><span>Monthly fee (main)</span><span>{{ formatPeso(info.branchBilling.monthlyFee) }}</span></div>
            <div class="d-flex justify-content-between" style="max-width: 28rem;">
              <span>Branch fee × {{ info.branchBilling.billedCount }}<template v-if="info.branchBilling.branchFee !== null"> ({{ formatPeso(info.branchBilling.branchFee) }} kada branch)</template></span>
              <span>{{ formatPeso(info.branchBilling.branchTotal) }}</span>
            </div>
            <div v-for="b in info.branchBilling.branches.filter((x) => x.inTrial)" :key="b.id" class="text-muted">{{ b.businessName }}: libre pa (trial hanggang {{ b.trialEndDate }})</div>
          </div>
        </div>
      </div>

      <div class="row g-3">
        <!-- GCash Info -->
        <div class="col-12 col-lg-5">
          <div class="card shadow-sm border-0 rounded-4 h-100">
            <div class="card-header bg-primary text-white rounded-top-4 py-2 px-3 small fw-semibold">
              <i class="bi bi-qr-code me-2"></i>Magbayad via GCash
            </div>
            <div class="card-body text-center">
              <img v-if="info.qrImageUrl" :src="info.qrImageUrl" alt="GCash QR" class="img-fluid mb-3 rounded" style="max-height: 240px;" />
              <div class="border rounded-3 p-2 mb-2">
                <div class="text-muted" style="font-size: 0.7rem;">GCash Number</div>
                <div class="d-flex align-items-center justify-content-center gap-2">
                  <span class="fw-bold fs-5">{{ info.gcashNumber || "—" }}</span>
                  <button v-if="info.gcashNumber" class="btn btn-sm btn-outline-primary py-0 px-2" title="Copy" aria-label="Kopyahin ang GCash number" @click="copyNumber">
                    <i class="bi bi-clipboard"></i>
                  </button>
                </div>
                <div class="small text-muted">{{ info.gcashName || "" }}</div>
              </div>
              <div class="alert alert-light border small text-start mb-0">
                <strong>Paano:</strong> Magpadala ng halaga sa GCash number sa itaas, tapos ilagay ang
                <strong>Reference No.</strong> sa form para ma-verify ng admin.
              </div>
            </div>
          </div>
        </div>

        <!-- Submit Payment -->
        <div class="col-12 col-lg-7">
          <div class="card shadow-sm border-0 rounded-4 h-100">
            <div class="card-header bg-dark text-white rounded-top-4 py-2 px-3 small fw-semibold">
              <i class="bi bi-pencil-square me-2"></i>I-submit ang Bayad
            </div>
            <div class="card-body">
              <div v-if="!auth.isAdmin" class="text-muted small">Ang Admin (may-ari) lang ang makakapag-submit ng bayad.</div>
              <div v-else class="row g-2">
                <div v-if="hasPending" class="col-12">
                  <div class="alert alert-info py-2 small mb-1"><i class="bi bi-hourglass-split me-1"></i>May bayad na naghihintay ng verification.</div>
                </div>
                <div class="col-12">
                  <label class="form-label small fw-semibold mb-1" for="bRef">GCash Reference No. <span class="text-danger">*</span></label>
                  <input id="bRef" v-model="form.referenceNumber" type="text" maxlength="60" class="form-control" placeholder="hal. 1234567890123" />
                </div>
                <div class="col-6">
                  <label class="form-label small fw-semibold mb-1" for="bAmt">Halaga (₱)</label>
                  <input id="bAmt" v-model="form.amount" type="number" min="0" step="0.01" class="form-control" placeholder="0.00" />
                </div>
                <div class="col-6">
                  <label class="form-label small fw-semibold mb-1" for="bDate">Petsa ng Bayad</label>
                  <input id="bDate" v-model="form.paymentDate" type="date" class="form-control" />
                </div>
                <div class="col-12">
                  <label class="form-label small fw-semibold mb-1" for="bPeriod">Para saang buwan (optional)</label>
                  <input id="bPeriod" v-model="form.periodCovered" type="text" maxlength="60" class="form-control" placeholder="hal. June 2026" />
                </div>
                <div class="col-12 mt-2">
                  <button class="btn btn-success w-100" :disabled="submitting || form.referenceNumber.trim().length < 4" @click="submitPayment">
                    <span v-if="submitting" class="spinner-border spinner-border-sm me-1"></span>
                    <i v-else class="bi bi-send me-1"></i>I-submit ang Bayad
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Payment History -->
      <div class="card shadow-sm border-0 rounded-4 mt-3">
        <div class="card-header bg-white rounded-top-4 py-2 px-3 small fw-semibold text-primary d-flex align-items-center">
          <i class="bi bi-clock-history me-2"></i>Payment History
          <button class="btn btn-sm btn-outline-secondary ms-auto py-0" title="I-refresh" aria-label="I-refresh" @click="load"><i class="bi bi-arrow-clockwise"></i></button>
        </div>
        <div class="card-body p-0">
          <div v-if="!info.payments.length" class="text-center text-muted py-4 small">Wala pang naipasang bayad.</div>
          <div v-else class="table-responsive">
            <table class="table table-hover table-sm mb-0 small align-middle">
              <thead class="table-light">
                <tr>
                  <th class="ps-3 text-end">Halaga</th><th>Reference</th><th>Petsa</th><th>Buwan</th>
                  <th class="text-center">Status</th><th>Na-verify</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in info.payments" :key="p.id">
                  <td class="ps-3 text-end fw-semibold">{{ formatPeso(p.amount) }}</td>
                  <td class="text-muted">{{ p.referenceNumber }}</td>
                  <td class="text-muted">{{ p.paymentDate || "—" }}</td>
                  <td class="text-muted">{{ p.periodCovered || "—" }}</td>
                  <td class="text-center">
                    <span :class="['badge', PAY_CLS[p.status] || 'bg-secondary']">{{ p.status }}</span>
                    <div v-if="p.status === 'REJECTED' && p.remarks" class="text-danger" style="font-size: 0.7rem;">{{ p.remarks }}</div>
                  </td>
                  <td class="text-muted" style="font-size: 0.7rem;">
                    {{ p.verifiedAt && p.status === "VERIFIED" ? fmtDT(p.verifiedAt) : "—" }}
                    <div v-if="p.extendedTo">→ hanggang {{ p.extendedTo }}</div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
