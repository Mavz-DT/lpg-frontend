<script setup>
import { ref, reactive, computed, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import ChipListInput from "../../components/ChipListInput.vue";
import ReceiptHeader from "../../components/ReceiptHeader.vue";
import { footerLines, DEFAULT_FOOTER } from "../../utils/receipt.js";
import { DELIVERY_FEATURE } from "../../config/features.js";

const auth = useAuthStore();
const loading = ref(true);
const saving = ref(false);
const error = ref("");
const success = ref("");

const form = reactive({
  enabledBrands: [],
  enabledSizes: [],
  customerTypes: [],
  defaultDeposits: {},
  enableCredit: true,
  enableDelivery: false,
  defaultDeliveryFee: 0,
  enableScheduledDelivery: false,
  allowCrossBrandSwap: false,
  crossBrandSwapFee: 0,
  defaultOpeningCash: 0,
  enableInstallment: false,
  installmentMonths: 6,
  closedWeekdays: [0],
  enableProductQr: false,
  enableGiveaways: false,
  enableCashDrawer: false,
  receiptName: "",
  receiptFooter: "",
});
// Resibo: ang address at contact ay sa negosyo mismo (pareho ng nasa Setup Wizard)
const biz = reactive({ address: "", contactNumber: "" });
const bizSaved = { address: "", contactNumber: "" };
function fillBiz(t) {
  for (const k of ["address", "contactNumber"]) { biz[k] = t?.[k] || ""; bizSaved[k] = biz[k]; }
}
const footerCount = computed(() => form.receiptFooter.split("\n").filter((l) => l.trim()).length);
const preview = computed(() => ({
  businessName: form.receiptName.trim() || auth.businessName,
  address: biz.address.trim(), contactNumber: biz.contactNumber.trim(), footer: form.receiptFooter,
}));
const WEEKDAYS = [[0, "Linggo"], [1, "Lunes"], [2, "Martes"], [3, "Miyerkules"], [4, "Huwebes"], [5, "Biyernes"], [6, "Sabado"]];
function toggleClosed(d) {
  const s = new Set(form.closedWeekdays);
  if (s.has(d)) s.delete(d); else s.add(d);
  form.closedWeekdays = [...s].sort();
}

function fill(s) {
  form.enabledBrands = [...(s.enabledBrands || [])];
  form.enabledSizes = [...(s.enabledSizes || [])];
  form.customerTypes = [...(s.customerTypes || [])];
  form.defaultDeposits = { ...(s.defaultDeposits || {}) };
  form.enableCredit = s.enableCredit;
  form.enableDelivery = s.enableDelivery;
  form.defaultDeliveryFee = s.defaultDeliveryFee ?? 0;
  form.enableScheduledDelivery = !!s.enableScheduledDelivery;
  form.allowCrossBrandSwap = s.allowCrossBrandSwap;
  form.crossBrandSwapFee = s.crossBrandSwapFee ?? 0;
  form.defaultOpeningCash = s.defaultOpeningCash ?? 0;
  form.enableInstallment = !!s.enableInstallment;
  form.installmentMonths = s.installmentMonths ?? 6;
  form.closedWeekdays = [...(s.closedWeekdays ?? [0])];
  form.enableProductQr = !!s.enableProductQr;
  form.enableGiveaways = !!s.enableGiveaways;
  form.enableCashDrawer = !!s.enableCashDrawer;
  form.receiptName = s.receiptName || "";
  form.receiptFooter = s.receiptFooter || "";
}

async function load() {
  loading.value = true;
  try {
    const [{ data }] = await Promise.all([api.get("/settings"), auth.refreshMe().catch(() => {})]);
    fill(data);
    fillBiz(auth.tenant);
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}

async function save() {
  error.value = "";
  success.value = "";
  saving.value = true;
  try {
    const { data } = await api.put("/settings", { ...form });
    fill(data);
    if (biz.address.trim() !== bizSaved.address || biz.contactNumber.trim() !== bizSaved.contactNumber) {
      fillBiz((await api.patch("/settings/business", { address: biz.address, contactNumber: biz.contactNumber })).data);
    }
    success.value = "Na-save ang settings.";
    auth.refreshMe().catch(() => {});
  } catch (e) {
    error.value = errMsg(e, "Hindi ma-save.");
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-gear me-2 text-primary"></i>Settings</h5>
        <small class="text-muted">Brands, sizes, default deposit, at mga feature toggle ng negosyo</small>
      </div>
      <div class="d-flex gap-2">
        <router-link to="/setup" class="btn btn-outline-primary btn-sm" title="Buksan ulit ang Setup Wizard"><i class="bi bi-magic me-1"></i>Setup Wizard</router-link>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="saving || loading" @click="save">
          <span v-if="saving" class="spinner-border spinner-border-sm me-1"></span>
          <i v-else class="bi bi-check2-circle me-1"></i>Save
        </button>
      </div>
    </div>

    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="success" class="alert alert-success py-2 small">{{ success }}</div>

    <div v-if="loading" class="text-center text-muted py-5"><span class="spinner-border"></span></div>

    <div v-else class="row g-3">
      <div class="col-12 col-xl-6">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body">
            <h6 class="fw-bold mb-1">Mga Brand na Hawak</h6>
            <p class="small text-muted mb-3">Hal. Petron Gasul, Solane, Phoenix. Kailangan muna dito bago gumawa ng product.</p>
            <ChipListInput v-model="form.enabledBrands" placeholder="Bagong brand…" :max-length="40" />
          </div>
        </div>
      </div>

      <div class="col-12 col-xl-6">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body">
            <h6 class="fw-bold mb-1">Mga Cylinder Size</h6>
            <p class="small text-muted mb-3">Hal. 2.7kg, 11kg, 22kg, 50kg.</p>
            <ChipListInput v-model="form.enabledSizes" placeholder="Bagong size (hal. 11kg)…" :max-length="20" />
          </div>
        </div>
      </div>

      <div class="col-12 col-xl-6">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body">
            <h6 class="fw-bold mb-1">Schedule — mga araw na sarado</h6>
            <p class="small text-muted mb-2">Gaya ng WRS: ang Monthly Bills ay hinahati sa mga bukas na araw lang (hal. ÷26 kapag sarado tuwing Linggo).</p>
            <div class="d-flex flex-wrap gap-2">
              <button v-for="w in WEEKDAYS" :key="w[0]" type="button" class="btn btn-sm"
                :class="form.closedWeekdays.includes(w[0]) ? 'btn-danger' : 'btn-outline-secondary'"
                :disabled="!form.closedWeekdays.includes(w[0]) && form.closedWeekdays.length >= 6" @click="toggleClosed(w[0])">
                {{ w[1] }}<i v-if="form.closedWeekdays.includes(w[0])" class="bi bi-x-circle ms-1"></i>
              </button>
            </div>
            <div class="form-text">Pula = sarado. {{ 7 - form.closedWeekdays.length }} bukas na araw kada linggo.</div>
          </div>
        </div>
      </div>

      <div class="col-12 col-xl-6">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body">
            <h6 class="fw-bold mb-1">Mga Uri ng Customer</h6>
            <p class="small text-muted mb-3">Para sa Customer Tracking (hal. Residential, Restaurant, Bakery, Laundry).</p>
            <ChipListInput v-model="form.customerTypes" placeholder="Bagong uri (hal. Hotel)…" :max-length="40" />
          </div>
        </div>
      </div>

      <div class="col-12 col-xl-6">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body">
            <h6 class="fw-bold mb-1">Default na Deposit kada Size</h6>
            <p class="small text-muted mb-3">
              Pang-prefill lang ito kapag gumagawa ng bagong product (para sa BORROW). Ang deposit ng mismong product ang masusunod.
            </p>
            <div v-if="!form.enabledSizes.length" class="small text-muted">Magdagdag muna ng size.</div>
            <div class="row g-2">
              <div v-for="size in form.enabledSizes" :key="size" class="col-6 col-md-4">
                <label class="form-label small fw-semibold mb-1">{{ size }}</label>
                <div class="input-group input-group-sm">
                  <span class="input-group-text">₱</span>
                  <input v-model.number="form.defaultDeposits[size]" type="number" min="0" step="0.01"
                    class="form-control" placeholder="0.00" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="col-12">
        <div class="card border-0 shadow-sm">
          <div class="card-body">
            <h6 class="fw-bold mb-1"><i class="bi bi-receipt me-1"></i>Resibo</h6>
            <p class="small text-muted mb-3">Lumalabas sa resibo ng benta, resibo ng bayad, at singil sa utang.</p>
            <div class="row g-3">
              <div class="col-md-7">
                <label class="form-label small fw-semibold mb-1" for="rcName">Pangalan sa resibo</label>
                <input id="rcName" v-model="form.receiptName" maxlength="120" class="form-control form-control-sm" :placeholder="auth.businessName" />
                <div class="form-text mb-2">Kapag blangko: <b>{{ auth.businessName }}</b> (registered name). Sa resibo lang ito; hindi nagbabago ang pangalan sa app, reports at billing.</div>
                <label class="form-label small fw-semibold mb-1" for="rcAddr">Address</label>
                <input id="rcAddr" v-model="biz.address" maxlength="200" class="form-control form-control-sm mb-2" placeholder="hal. Purok 3, Brgy. San Isidro, Tarlac City" />
                <label class="form-label small fw-semibold mb-1" for="rcContact">Contact number</label>
                <input id="rcContact" v-model="biz.contactNumber" maxlength="30" inputmode="tel" class="form-control form-control-sm mb-2" placeholder="0917 123 4567" />
                <label class="form-label small fw-semibold mb-1" for="rcFooter">Footer</label>
                <textarea id="rcFooter" v-model="form.receiptFooter" rows="3" maxlength="250" class="form-control form-control-sm" :class="{ 'is-invalid': footerCount > 5 }" :placeholder="DEFAULT_FOOTER"></textarea>
                <div class="form-text" :class="{ 'text-danger': footerCount > 5 }">Hanggang 5 linya. Kapag blangko: "{{ DEFAULT_FOOTER }}"</div>
              </div>
              <div class="col-md-5">
                <div class="small fw-semibold mb-1">Preview</div>
                <div class="receipt-preview border rounded p-3 mx-auto small">
                  <ReceiptHeader :info="preview" />
                  <hr class="my-1">
                  <div class="d-flex justify-content-between"><span>Refill 11kg x1</span><span>950.00</span></div>
                  <hr class="my-1">
                  <div class="d-flex justify-content-between fw-bold"><span>KABUUAN</span><span>950.00</span></div>
                  <hr class="my-1">
                  <div class="text-center text-break"><div v-for="(l, i) in footerLines(preview)" :key="i">{{ l }}</div></div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="col-12 col-xl-6">
        <div class="card border-0 shadow-sm h-100">
          <div class="card-body">
            <h6 class="fw-bold mb-3">Mga Feature</h6>

            <div class="form-check form-switch mb-2">
              <input id="tgCredit" v-model="form.enableCredit" class="form-check-input" type="checkbox" />
              <label class="form-check-label small" for="tgCredit">Utang / Credit ng suki</label>
            </div>
            <div class="form-check form-switch mb-2">
              <input id="tgInstallment" v-model="form.enableInstallment" class="form-check-input" type="checkbox" />
              <label class="form-check-label small" for="tgInstallment">Hulugang tangke <span class="text-muted">(downpayment + buwanang hulog)</span></label>
            </div>
            <div v-if="form.enableInstallment" class="ms-4 mb-2">
              <label class="form-label small fw-semibold mb-1" for="instMonths">Default na bilang ng buwan</label>
              <input id="instMonths" v-model.number="form.installmentMonths" type="number" min="1" max="24" class="form-control form-control-sm" style="max-width: 120px;" />
            </div>
            <!-- Delivery: naka-tago (config/features.js) — pang-WRS -->
            <template v-if="DELIVERY_FEATURE">
            <div class="form-check form-switch mb-2">
              <input id="tgDelivery" v-model="form.enableDelivery" class="form-check-input" type="checkbox" />
              <label class="form-check-label small" for="tgDelivery">Delivery <span class="text-muted">(riders, COD, remittance)</span></label>
            </div>
            <div v-if="form.enableDelivery" class="ms-4 mb-2">
              <label class="form-label small fw-semibold mb-1">Default na delivery fee</label>
              <div class="input-group input-group-sm mb-1" style="max-width: 220px;">
                <span class="input-group-text">₱</span>
                <input v-model.number="form.defaultDeliveryFee" type="number" min="0" step="0.01" class="form-control" />
              </div>
              <div class="form-text mt-0 mb-2">Pwedeng baguhin kada order.</div>
              <div class="form-check form-switch">
                <input id="tgSched" v-model="form.enableScheduledDelivery" class="form-check-input" type="checkbox" />
                <label class="form-check-label small" for="tgSched">Scheduled delivery ("Para kailan")</label>
              </div>
            </div>

            </template>

            <hr class="my-3">
            <div class="small mb-2">
              <strong>Refill</strong> = empty ng customer → full namin, <strong>parehong brand</strong>.
              <strong>Swap</strong> = <strong>ibang brand</strong> ang empty ng customer (parehong size, hal. empty Solane 11kg → full Petron 11kg).
            </div>
            <div class="mb-2" style="max-width: 260px;">
              <label class="form-label small fw-semibold mb-1" for="swapFee">Default na swap fee (kada tangke)</label>
              <div class="input-group input-group-sm">
                <span class="input-group-text">₱</span>
                <input id="swapFee" v-model.number="form.crossBrandSwapFee" type="number" min="0" step="0.01" class="form-control" />
              </div>
              <div class="form-text">Para sa Swap lang. 0 = walang dagdag. Pwedeng baguhin ng cashier kada transaksyon.</div>
            </div>

            <hr class="my-3">
            <div class="mb-2" style="max-width: 260px;">
              <label class="form-label small fw-semibold mb-1" for="openingCash">Default na panimulang pera sa kaha</label>
              <div class="input-group input-group-sm">
                <span class="input-group-text">₱</span>
                <input id="openingCash" v-model.number="form.defaultOpeningCash" type="number" min="0" step="0.01" class="form-control" />
              </div>
              <div class="form-text">Panukli sa umaga, para sa Cash Count. Pwedeng baguhin kada araw.</div>
            </div>

            <hr class="my-3">
            <div class="form-check form-switch mb-2">
              <input id="tgQr" v-model="form.enableProductQr" class="form-check-input" type="checkbox" />
              <label class="form-check-label small" for="tgQr">
                <strong>QR code ng produkto</strong>
                <span class="text-muted">(mag-print ng QR label at i-scan sa POS o Products &amp; Pricing; puwede rin ang factory barcode at scanner gun)</span>
              </label>
            </div>

            <hr class="my-3">
            <div class="form-check form-switch mb-2">
              <input id="tgGive" v-model="form.enableGiveaways" class="form-check-input" type="checkbox" />
              <label class="form-check-label small" for="tgGive">
                <strong>Giveaways</strong>
                <span class="text-muted">(calendar, payong, tasa… na libreng regalo: may stock, walang presyo, at nakatala sa bawat customer kung kailan nakatanggap)</span>
              </label>
            </div>

            <hr class="my-3">
            <div class="form-check form-switch mb-2">
              <input id="tgDrawer" v-model="form.enableCashDrawer" class="form-check-input" type="checkbox" />
              <label class="form-check-label small" for="tgDrawer">
                <strong>Cash drawer</strong>
                <span class="text-muted">(button na "Buksan ang drawer" sa resibo at sa Expenses, Maintenance at Bills — para sa kaha na nakakabit sa printer, RawBT o USB)</span>
              </label>
            </div>

            <hr class="my-3">
            <div class="form-check form-switch opacity-50">
              <input id="tgAuto" class="form-check-input" type="checkbox" disabled />
              <label class="form-check-label small" for="tgAuto">Auto-LPG (per liter) <span class="badge text-bg-secondary">Malapit na</span></label>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.receipt-preview { max-width: 300px; font-family: "Courier New", monospace; background: #fff; color: #000; }
</style>
