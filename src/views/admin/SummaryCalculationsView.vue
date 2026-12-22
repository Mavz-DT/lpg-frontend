<script setup>
import { ref, reactive, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { DELIVERY_FEATURE } from "../../config/features.js";

// ============================================================================
// Summary Calculations (gaya ng online WRS) — kung paano kinukuwenta ang
// Cash on Hand, Monthly Bills, sahod ng Payslip, at Total Remittance ng driver.
// Sa LPG: laging bawas sa Cash on Hand ang binayaran mula sa KAHA (aktwal na pera).
// Ang mga toggle ay para ibawas DIN ang galing sa Owner.
// ============================================================================
const loading = ref(true);
const saving = ref(false);
const error = ref("");
const success = ref("");

const f = reactive({
  cohDeductLabor: false, cohDeductOperations: false, cohDeductBills: false, cohDeductMaintenance: false,
  billsOnPaidDateOnly: false, payslipsOnPaidDateOnly: false,
  driverTotalInclSettledRemittance: true, driverTotalInclSettledBalance: true, driverTotalInclUnsettledRemittance: false, driverTotalInclPartialPayments: true,
});

const deductionItems = [
  { key: "cohDeductLabor", label: "Labor Cost", icon: "bi-person-check", hint: "Sahod (payslip / Salary Table) na binayaran ng Owner" },
  { key: "cohDeductOperations", label: "Operations Expenses", icon: "bi-cash-stack", hint: "Daily Expenses na binayaran ng Owner" },
  { key: "cohDeductBills", label: "Monthly Bills", icon: "bi-receipt", hint: "Bills na binayaran ng Owner (sa araw ng bayad)" },
  { key: "cohDeductMaintenance", label: "Maintenance", icon: "bi-tools", hint: "Maintenance na binayaran ng Owner" },
];
const driverItems = [
  { key: "driverTotalInclSettledRemittance", label: "Settled Remittance", icon: "bi-cash-coin", hint: "COD na buong nakolekta sa mga delivery ngayong araw" },
  { key: "driverTotalInclSettledBalance", label: "Settled Balance", icon: "bi-arrow-down-circle", hint: "Bayad sa dating utang na tinanggap ng rider" },
  { key: "driverTotalInclUnsettledRemittance", label: "Unsettled Remittance", icon: "bi-exclamation-circle", hint: "Kulang sa COD (naging utang) sa mga delivery ngayong araw" },
  { key: "driverTotalInclPartialPayments", label: "Partial Payments", icon: "bi-coin", hint: "Cash na nakolekta sa mga delivery na may kulang pa" },
];

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const { data } = await api.get("/settings");
    for (const k of Object.keys(f)) if (typeof data[k] === "boolean") f[k] = data[k];
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
async function save() {
  saving.value = true;
  error.value = "";
  success.value = "";
  try {
    await api.put("/settings", { ...f });
    success.value = "Na-save ang Summary Calculations.";
    setTimeout(() => { success.value = ""; }, 3000);
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    saving.value = false;
  }
}
onMounted(load);
</script>

<template>
  <div>
    <h5 class="fw-bold text-primary mb-1"><i class="bi bi-calculator me-2"></i>Summary Calculations</h5>
    <p class="small text-muted mb-3">Kung paano kinukuwenta ang mga total sa Reports, Dashboard at Salary Table.</p>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="success" class="alert alert-success py-2 small">{{ success }}</div>
    <div v-if="loading" class="text-center py-5"><span class="spinner-border text-primary"></span></div>

    <template v-else>
      <!-- Cash on Hand -->
      <div class="card shadow-sm border-0 rounded-4 mb-4">
        <div class="card-header bg-primary text-white rounded-top-4 py-2 px-3"><i class="bi bi-wallet2 me-2"></i>Cash on Hand</div>
        <div class="card-body">
          <p class="small text-muted mb-3">
            <strong>Formula:</strong> Cash on Hand = cash na pumasok (benta, bayad sa utang, hulog, remit ng rider) − lahat ng binayaran mula sa
            <strong>Kaha</strong> − kinuha ng may-ari (personal). Hindi kasama ang GCash/Bank at ang utang (hindi cash). I-on sa ibaba kung gusto mong ibawas
            <strong>din</strong> ang binayaran ng <strong>Owner</strong>.
          </p>
          <div class="row g-2">
            <div v-for="item in deductionItems" :key="item.key" class="col-12 col-md-6">
              <div class="border rounded-3 p-2 h-100" :class="f[item.key] ? 'border-primary bg-light' : ''">
                <div class="form-check form-switch mb-0">
                  <input :id="item.key" v-model="f[item.key]" class="form-check-input" type="checkbox" />
                  <label class="form-check-label" :for="item.key">
                    <span class="fw-semibold"><i :class="['bi me-1', item.icon]"></i>{{ item.label }}</span>
                    <div class="small text-muted">{{ item.hint }}</div>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="alert alert-info small">
        <i class="bi bi-info-circle me-2"></i>Nag-a-apply ito sa <strong>Cash on Hand</strong> ng Dashboard at Reports (Daily Summary, MTD, YTD, Cash).
        Default: naka-OFF lahat — ang galing sa Kaha lang ang ibinabawas.
      </div>

      <!-- Monthly Bills -->
      <div class="card shadow-sm border-0 rounded-4 mb-4">
        <div class="card-header bg-primary text-white rounded-top-4 py-2 px-3"><i class="bi bi-receipt me-2"></i>Monthly Bills</div>
        <div class="card-body">
          <p class="small text-muted mb-3">Paano isasama ang <strong>Monthly Bills</strong> sa araw-araw na gastos at Net kita?</p>
          <div class="row g-2">
            <div class="col-12 col-md-6">
              <div class="border rounded-3 p-2 h-100" :class="!f.billsOnPaidDateOnly ? 'border-primary bg-light' : ''">
                <div class="form-check mb-0">
                  <input id="billsSpread" v-model="f.billsOnPaidDateOnly" class="form-check-input" type="radio" :value="false" />
                  <label class="form-check-label" for="billsSpread">
                    <span class="fw-semibold"><i class="bi bi-calendar-week me-1"></i>Spread across operating days</span>
                    <div class="small text-muted">Hahatiin ang bill ng buwan sa bilang ng bukas na araw — may bahagi kada araw. (Default)</div>
                  </label>
                </div>
              </div>
            </div>
            <div class="col-12 col-md-6">
              <div class="border rounded-3 p-2 h-100" :class="f.billsOnPaidDateOnly ? 'border-primary bg-light' : ''">
                <div class="form-check mb-0">
                  <input id="billsPaid" v-model="f.billsOnPaidDateOnly" class="form-check-input" type="radio" :value="true" />
                  <label class="form-check-label" for="billsPaid">
                    <span class="fw-semibold"><i class="bi bi-calendar-check me-1"></i>On paid date only</span>
                    <div class="small text-muted">Buong halaga lalabas <strong>sa Date Paid lang</strong> — wala sa ibang araw. Hindi pa kasama ang hindi pa bayad.</div>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Payslip Labor -->
      <div class="card shadow-sm border-0 rounded-4 mb-4">
        <div class="card-header bg-primary text-white rounded-top-4 py-2 px-3"><i class="bi bi-person-badge me-2"></i>Payslip Labor</div>
        <div class="card-body">
          <p class="small text-muted mb-3">Paano isasama ang sahod mula sa <strong>Payslips</strong> (at sahod sa Salary Table) sa araw-araw na Labor Cost?</p>
          <div class="row g-2">
            <div class="col-12 col-md-6">
              <div class="border rounded-3 p-2 h-100" :class="!f.payslipsOnPaidDateOnly ? 'border-primary bg-light' : ''">
                <div class="form-check mb-0">
                  <input id="psSpread" v-model="f.payslipsOnPaidDateOnly" class="form-check-input" type="radio" :value="false" />
                  <label class="form-check-label" for="psSpread">
                    <span class="fw-semibold"><i class="bi bi-calendar-week me-1"></i>Per covered date</span>
                    <div class="small text-muted">Lalabas ang sahod sa bawat araw ng attendance na sakop ng payslip. (Default)</div>
                  </label>
                </div>
              </div>
            </div>
            <div class="col-12 col-md-6">
              <div class="border rounded-3 p-2 h-100" :class="f.payslipsOnPaidDateOnly ? 'border-primary bg-light' : ''">
                <div class="form-check mb-0">
                  <input id="psPaid" v-model="f.payslipsOnPaidDateOnly" class="form-check-input" type="radio" :value="true" />
                  <label class="form-check-label" for="psPaid">
                    <span class="fw-semibold"><i class="bi bi-calendar-check me-1"></i>On paid date only</span>
                    <div class="small text-muted">Buong total ng payslip lalabas <strong>sa araw na naging paid</strong> lang. Ang attendance na wala pang payslip ay nasa araw pa rin nito.</div>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Driver's Summary (naka-tago kasama ng delivery — config/features.js) -->
      <div v-if="DELIVERY_FEATURE" class="card shadow-sm border-0 rounded-4 mb-4">
        <div class="card-header bg-primary text-white rounded-top-4 py-2 px-3"><i class="bi bi-truck-front me-2"></i>Driver's Summary</div>
        <div class="card-body">
          <p class="small text-muted mb-3">Aling bahagi ang isasama sa <strong>Total Remittance</strong> ng bawat driver (Reports → Drivers)? <strong>Total Remittance = kabuuan</strong> ng mga naka-check.</p>
          <div class="row g-2">
            <div v-for="item in driverItems" :key="item.key" class="col-12 col-md-6 col-xl-3">
              <div class="border rounded-3 p-2 h-100" :class="f[item.key] ? 'border-primary bg-light' : ''">
                <div class="form-check form-switch mb-0">
                  <input :id="item.key" v-model="f[item.key]" class="form-check-input" type="checkbox" />
                  <label class="form-check-label" :for="item.key">
                    <span class="fw-semibold"><i :class="['bi me-1', item.icon]"></i>{{ item.label }}</span>
                    <div class="small text-muted">{{ item.hint }}</div>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="mb-4">
        <button class="btn btn-primary px-4" :disabled="saving" @click="save">
          <span v-if="saving" class="spinner-border spinner-border-sm me-2"></span><i v-else class="bi bi-save me-2"></i>Save Settings
        </button>
      </div>
    </template>
  </div>
</template>
