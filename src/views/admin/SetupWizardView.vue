<script setup>
// ============================================================================
// Initial Setup Wizard (ADMIN) — para sa bagong registered / trial na account.
// 1 Negosyo · 2 Produkto at presyo · 3 Paunang stock · 4 Mga feature · 5 Staff · 6 Tapos
// Bawat hakbang ay gumagamit ng karaniwang API (settings, pricing, products, inventory, users),
// kaya pareho ang resulta kung sa wizard o sa kani-kaniyang page ginawa.
// Pwedeng laktawan; mabubuksan ulit sa Settings → Setup Wizard.
// ============================================================================
import { ref, reactive, computed, onMounted } from "vue";
import { useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import { formatPeso } from "../../composables/useMoney.js";

const auth = useAuthStore();
const router = useRouter();

const STEPS = [
  { key: "biz", label: "Negosyo", icon: "bi-shop" },
  { key: "products", label: "Produkto at presyo", icon: "bi-tags" },
  { key: "stock", label: "Paunang stock", icon: "bi-box-seam" },
  { key: "features", label: "Mga feature", icon: "bi-toggles" },
  { key: "staff", label: "Staff", icon: "bi-person-plus" },
  { key: "done", label: "Tapos", icon: "bi-flag" },
];
const step = ref(0);
const busy = ref(false);
const err = ref("");
const loading = ref(true);

// ----- 1. Negosyo -----
const biz = reactive({ ownerName: "", address: "", contactNumber: "" });

// ----- 2. Produkto at presyo -----
const settings = ref({ enabledBrands: [], enabledSizes: [], defaultDeposits: {} });
const products = ref([]); // { _id, brand, size, kind, sell, refillPrice, newSetPrice, depositAmount }
const cylinders = computed(() => products.value.filter((p) => p.kind !== "ACCESSORY"));
const accessories = computed(() => products.value.filter((p) => p.kind === "ACCESSORY"));
const sellCount = computed(() => products.value.filter((p) => p.sell).length);
const blankCyl = () => ({ brand: "", size: "", refillPrice: "", newSetPrice: "", depositAmount: "" });
const newCyl = reactive(blankCyl());
const newAcc = reactive({ brand: "", refillPrice: "" });
const depositFor = (size) => Number(settings.value.defaultDeposits?.[size] || 0) || "";

// ----- 3. Paunang stock -----
const stock = ref([]); // { product, brand, size, kind, fullQty, emptyQty, full, empty }

// ----- 4. Mga feature -----
const feat = reactive({ enableCredit: true, enableInstallment: false, defaultOpeningCash: "" });

// ----- 5. Staff -----
const users = ref([]);
const staff = reactive({ fullName: "", username: "", password: "" });
const staffMsg = ref("");

const num = (v) => (v === "" || v == null ? 0 : Number(v));

async function loadProducts() {
  const [{ data: ps }, { data: st }] = await Promise.all([
    api.get("/products", { params: { includeInactive: "1" } }),
    api.get("/settings"),
  ]);
  settings.value = st;
  products.value = ps
    .sort((a, b) => (a.kind === "ACCESSORY") - (b.kind === "ACCESSORY") || a.brand.localeCompare(b.brand) || parseFloat(a.size) - parseFloat(b.size))
    .map((p) => ({
      _id: p._id, brand: p.brand, size: p.size, kind: p.kind || "CYLINDER", wasActive: !!p.active, sell: !!p.active,
      refillPrice: p.refillPrice > 0 ? p.refillPrice : "",
      newSetPrice: p.newSetPrice > 0 ? p.newSetPrice : "",
      depositAmount: p.kind === "ACCESSORY" ? "" : (p.depositAmount > 0 ? p.depositAmount : depositFor(p.size)),
    }));
}
async function loadStock() {
  const { data } = await api.get("/inventory");
  stock.value = (data.rows || []).map((r) => ({ ...r, full: r.fullQty, empty: r.emptyQty }));
}

onMounted(async () => {
  try {
    await auth.refreshMe().catch(() => {}); // pinakabagong address/contact (baka luma ang naka-save sa device)
    const t = auth.tenant || {};
    Object.assign(biz, { ownerName: auth.user?.fullName || "", address: t.address || "", contactNumber: t.contactNumber || "" });
    await loadProducts();
    const s = settings.value;
    Object.assign(feat, { enableCredit: s.enableCredit !== false, enableInstallment: !!s.enableInstallment, defaultOpeningCash: s.defaultOpeningCash > 0 ? s.defaultOpeningCash : "" });
    users.value = (await api.get("/users")).data.users || [];
  } catch (e) {
    err.value = errMsg(e, "Hindi ma-load ang setup.");
  } finally {
    loading.value = false;
  }
});

// ----- Pag-save kada hakbang -----
async function saveBiz() {
  await api.patch("/settings/business", { address: biz.address, contactNumber: biz.contactNumber, ownerName: biz.ownerName });
  await auth.refreshMe(); // para sa resibo at kung bubuksan ulit ang wizard
}

async function addCylinder() {
  err.value = "";
  const brand = newCyl.brand.trim();
  const size = newCyl.size.trim();
  if (brand.length < 2 || !size) { err.value = "Ilagay ang brand at size ng tangke."; return; }
  if (!(num(newCyl.refillPrice) > 0)) { err.value = "Ilagay ang Refill/Swap na presyo ng bagong tangke."; return; }
  busy.value = true;
  try {
    const s = settings.value;
    const brands = s.enabledBrands || [];
    const sizes = s.enabledSizes || [];
    const has = (list, v) => list.some((x) => x.toLowerCase() === v.toLowerCase());
    if (!has(brands, brand) || !has(sizes, size)) {
      await api.put("/settings", {
        enabledBrands: has(brands, brand) ? brands : [...brands, brand],
        enabledSizes: has(sizes, size) ? sizes : [...sizes, size],
      });
    }
    const pick = (list, v) => list.find((x) => x.toLowerCase() === v.toLowerCase()) || v;
    await api.post("/products", {
      brand: pick(brands, brand), size: pick(sizes, size),
      refillPrice: num(newCyl.refillPrice), newSetPrice: num(newCyl.newSetPrice),
      ...(newCyl.depositAmount !== "" ? { depositAmount: num(newCyl.depositAmount) } : {}),
    });
    await keepEdits(loadProducts);
    Object.assign(newCyl, blankCyl());
  } catch (e) {
    err.value = errMsg(e, "Hindi maidagdag ang tangke.");
  } finally {
    busy.value = false;
  }
}
async function addAccessory() {
  err.value = "";
  if (newAcc.brand.trim().length < 2 || !(num(newAcc.refillPrice) > 0)) { err.value = "Ilagay ang pangalan at presyo ng accessory."; return; }
  busy.value = true;
  try {
    await api.post("/products", { kind: "ACCESSORY", brand: newAcc.brand.trim(), size: "Standard", refillPrice: num(newAcc.refillPrice) });
    await keepEdits(loadProducts);
    Object.assign(newAcc, { brand: "", refillPrice: "" });
  } catch (e) {
    err.value = errMsg(e, "Hindi maidagdag ang accessory.");
  } finally {
    busy.value = false;
  }
}
// Huwag mawala ang mga na-type na presyo/check kapag nag-reload ang listahan
async function keepEdits(reload) {
  const prev = new Map(products.value.map((p) => [String(p._id), p]));
  await reload();
  for (const p of products.value) {
    const o = prev.get(String(p._id));
    if (o) Object.assign(p, { sell: o.sell, refillPrice: o.refillPrice, newSetPrice: o.newSetPrice, depositAmount: o.depositAmount });
  }
}

async function saveProducts() {
  const sell = products.value.filter((p) => p.sell);
  if (!sell.length) throw new Error("Pumili ng kahit isang tangke o item na binebenta.");
  const noPrice = sell.filter((p) => !(num(p.refillPrice) > 0));
  if (noPrice.length) throw new Error(`Lagyan ng presyo: ${noPrice.map((p) => `${p.brand} ${p.size}`).join(", ")}.`);
  await api.post("/pricing/update", {
    note: "Setup Wizard",
    items: sell.map((p) => ({
      productId: p._id, refillPrice: num(p.refillPrice),
      newSetPrice: p.kind === "ACCESSORY" ? 0 : num(p.newSetPrice),
      depositAmount: p.kind === "ACCESSORY" ? 0 : num(p.depositAmount),
    })),
  });
  for (const p of products.value) {
    if (p.sell !== p.wasActive) await api.patch(`/products/${p._id}`, { active: p.sell });
  }
  await keepEdits(loadProducts);
  await loadStock();
}

async function saveStock() {
  for (const r of stock.value) {
    const fullDelta = Math.trunc(num(r.full)) - r.fullQty;
    const emptyDelta = r.kind === "ACCESSORY" ? 0 : Math.trunc(num(r.empty)) - r.emptyQty;
    if (num(r.full) < 0 || num(r.empty) < 0) throw new Error(`Hindi pwedeng negatibo ang bilang ng ${r.brand} ${r.size}.`);
    if (!fullDelta && !emptyDelta) continue;
    await api.post("/inventory/adjust", { productId: r.product, fullDelta, emptyDelta, reason: "Paunang stock (Setup Wizard)" });
  }
  await loadStock();
}

async function saveFeatures() {
  await api.put("/settings", {
    enableCredit: !!feat.enableCredit,
    enableInstallment: !!feat.enableInstallment,
    defaultOpeningCash: num(feat.defaultOpeningCash),
  });
}

async function addStaff() {
  err.value = "";
  staffMsg.value = "";
  busy.value = true;
  try {
    const { data } = await api.post("/users", { ...staff, role: "STAFF", enabledMenus: ["pos", "customers"] });
    users.value = [...users.value, data];
    staffMsg.value = `Nagawa ang account ni ${data.fullName || data.username}. Business ID: ${auth.slug} · Username: ${data.username}`;
    Object.assign(staff, { fullName: "", username: "", password: "" });
  } catch (e) {
    err.value = errMsg(e, "Hindi magawa ang account.");
  } finally {
    busy.value = false;
  }
}

const SAVERS = { biz: saveBiz, products: saveProducts, stock: saveStock, features: saveFeatures };
async function next() {
  err.value = "";
  const save = SAVERS[STEPS[step.value].key];
  busy.value = true;
  try {
    if (save) await save();
    if (STEPS[step.value].key === "products" && !stock.value.length) await loadStock();
    step.value = Math.min(step.value + 1, STEPS.length - 1);
    window.scrollTo({ top: 0 });
  } catch (e) {
    err.value = e.response ? errMsg(e, "Hindi ma-save.") : e.message;
  } finally {
    busy.value = false;
  }
}
async function skipStep() {
  err.value = "";
  if (STEPS[step.value].key === "products" && !stock.value.length) await loadStock().catch(() => {});
  step.value = Math.min(step.value + 1, STEPS.length - 1);
  window.scrollTo({ top: 0 });
}
function back() { err.value = ""; step.value = Math.max(0, step.value - 1); }

async function finish(to) {
  busy.value = true;
  err.value = "";
  try {
    await api.post("/settings/setup-done");
    await auth.refreshMe();
    router.push(to);
  } catch (e) {
    err.value = errMsg(e, "Hindi matapos ang setup.");
  } finally {
    busy.value = false;
  }
}
const later = () => finish("/dashboard");

const stockSet = computed(() => stock.value.filter((r) => r.fullQty || r.emptyQty).length);
</script>

<template>
  <div class="setup-page mx-auto" style="max-width: 960px;">
    <div class="d-flex flex-wrap align-items-start justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold text-primary mb-0"><i class="bi bi-magic me-2"></i>Setup Wizard</h5>
        <small class="text-muted">Ilang hakbang lang para handa nang magbenta ang <b>{{ auth.businessName }}</b>.</small>
      </div>
      <button v-if="step < STEPS.length - 1 && auth.tenant?.setupPending" type="button" class="btn btn-sm btn-link text-muted" :disabled="busy" @click="later">
        Gagawin ko mamaya <i class="bi bi-arrow-right-short"></i>
      </button>
      <router-link v-else-if="step < STEPS.length - 1" to="/settings" class="btn btn-sm btn-link text-muted">Isara <i class="bi bi-x-lg"></i></router-link>
    </div>

    <!-- Progress -->
    <ol class="setup-steps list-unstyled d-flex gap-1 mb-3" aria-label="Mga hakbang">
      <li v-for="(s, i) in STEPS" :key="s.key" class="flex-fill text-center" :class="{ done: i < step, cur: i === step }" :aria-current="i === step ? 'step' : undefined">
        <span class="dot"><i v-if="i < step" class="bi bi-check-lg"></i><i v-else :class="['bi', s.icon]"></i></span>
        <span class="lbl d-none d-md-block">{{ s.label }}</span>
      </li>
    </ol>
    <div class="small text-muted mb-2 d-md-none">Hakbang {{ step + 1 }} sa {{ STEPS.length }}: <b>{{ STEPS[step].label }}</b></div>

    <div v-if="loading" class="text-center py-5"><span class="spinner-border text-primary"></span></div>
    <div v-else class="card border-0 shadow-sm">
      <div class="card-body">
        <div v-if="err" class="alert alert-danger py-2 small"><i class="bi bi-exclamation-octagon me-1"></i>{{ err }}</div>

        <!-- 1. Negosyo -->
        <template v-if="STEPS[step].key === 'biz'">
          <h6 class="fw-bold"><i class="bi bi-shop me-1 text-primary"></i>Impormasyon ng negosyo</h6>
          <p class="small text-muted">Lumalabas ang address at contact number sa resibo.</p>
          <div class="row g-2">
            <div class="col-md-6">
              <label class="form-label small fw-semibold">Pangalan ng negosyo</label>
              <input :value="auth.businessName" class="form-control form-control-sm" disabled />
              <div class="form-text">Business ID: <b>{{ auth.slug }}</b>. Para palitan ang pangalan, i-message ang support. Kung sa resibo lang: Settings → Resibo.</div>
            </div>
            <div class="col-md-6">
              <label class="form-label small fw-semibold" for="wz-owner">Pangalan ng may-ari</label>
              <input id="wz-owner" v-model="biz.ownerName" maxlength="120" class="form-control form-control-sm" placeholder="hal. Juan Dela Cruz" />
            </div>
            <div class="col-md-8">
              <label class="form-label small fw-semibold" for="wz-addr">Address</label>
              <input id="wz-addr" v-model="biz.address" maxlength="200" class="form-control form-control-sm" placeholder="hal. Purok 3, Brgy. San Isidro, Tarlac City" />
            </div>
            <div class="col-md-4">
              <label class="form-label small fw-semibold" for="wz-contact">Contact number</label>
              <input id="wz-contact" v-model="biz.contactNumber" maxlength="30" inputmode="tel" class="form-control form-control-sm" placeholder="0917 123 4567" />
            </div>
          </div>
        </template>

        <!-- 2. Produkto at presyo -->
        <template v-else-if="STEPS[step].key === 'products'">
          <h6 class="fw-bold"><i class="bi bi-tags me-1 text-primary"></i>Ano ang binebenta mo, at magkano?</h6>
          <p class="small text-muted mb-2">
            I-check ang mga binebenta at ilagay ang presyo. Ang hindi naka-check ay hindi lalabas sa Daily Sales (mabubuksan ulit sa Products &amp; Pricing).
            <b>Refill/Swap</b> = palit ng empty; <b>New Set</b> = tangke + gas (bagong customer); <b>Deposit</b> = para sa Borrow (pahiram), ibinabalik.
          </p>

          <div class="table-responsive no-sticky mb-2">
            <table class="table table-sm align-middle small mb-0 setup-table">
              <thead class="table-light"><tr><th style="width: 2.5rem;"></th><th>Tangke</th><th class="text-end">Refill/Swap ₱</th><th class="text-end">New Set ₱</th><th class="text-end">Deposit ₱</th></tr></thead>
              <tbody>
                <tr v-for="p in cylinders" :key="p._id" :class="{ 'text-muted': !p.sell }">
                  <td><input v-model="p.sell" type="checkbox" class="form-check-input" :aria-label="`Binebenta ang ${p.brand} ${p.size}`" /></td>
                  <td class="fw-semibold text-nowrap">{{ p.brand }} {{ p.size }}</td>
                  <td><input v-model="p.refillPrice" type="number" min="0" step="0.01" inputmode="decimal" class="form-control form-control-sm text-end" :disabled="!p.sell" :aria-label="`Refill ng ${p.brand} ${p.size}`" /></td>
                  <td><input v-model="p.newSetPrice" type="number" min="0" step="0.01" inputmode="decimal" class="form-control form-control-sm text-end" :disabled="!p.sell" :aria-label="`New Set ng ${p.brand} ${p.size}`" /></td>
                  <td><input v-model="p.depositAmount" type="number" min="0" step="0.01" inputmode="decimal" class="form-control form-control-sm text-end" :disabled="!p.sell" :aria-label="`Deposit ng ${p.brand} ${p.size}`" /></td>
                </tr>
                <tr class="add-row">
                  <td><i class="bi bi-plus-circle text-primary"></i></td>
                  <td>
                    <div class="d-flex gap-1">
                      <input v-model="newCyl.brand" list="wz-brands" maxlength="40" class="form-control form-control-sm" placeholder="Brand (hal. Petron)" aria-label="Brand ng bagong tangke" />
                      <input v-model="newCyl.size" list="wz-sizes" maxlength="20" class="form-control form-control-sm" style="max-width: 90px;" placeholder="11kg" aria-label="Size ng bagong tangke" />
                    </div>
                    <datalist id="wz-brands"><option v-for="b in settings.enabledBrands" :key="b" :value="b" /></datalist>
                    <datalist id="wz-sizes"><option v-for="s in settings.enabledSizes" :key="s" :value="s" /></datalist>
                  </td>
                  <td><input v-model="newCyl.refillPrice" type="number" min="0" step="0.01" class="form-control form-control-sm text-end" aria-label="Refill ng bagong tangke" /></td>
                  <td><input v-model="newCyl.newSetPrice" type="number" min="0" step="0.01" class="form-control form-control-sm text-end" aria-label="New Set ng bagong tangke" /></td>
                  <td>
                    <div class="d-flex gap-1">
                      <input v-model="newCyl.depositAmount" type="number" min="0" step="0.01" class="form-control form-control-sm text-end" :placeholder="String(depositFor(newCyl.size) || '')" aria-label="Deposit ng bagong tangke" />
                      <button type="button" class="btn btn-sm btn-primary text-nowrap" :disabled="busy" @click="addCylinder">Idagdag</button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="table-responsive no-sticky">
            <table class="table table-sm align-middle small mb-0 setup-table">
              <thead class="table-light"><tr><th style="width: 2.5rem;"></th><th>Accessory</th><th class="text-end" style="width: 40%;">Presyo ₱</th></tr></thead>
              <tbody>
                <tr v-for="p in accessories" :key="p._id" :class="{ 'text-muted': !p.sell }">
                  <td><input v-model="p.sell" type="checkbox" class="form-check-input" :aria-label="`Binebenta ang ${p.brand}`" /></td>
                  <td class="fw-semibold">{{ p.brand }}<span v-if="p.size && p.size !== 'Standard'"> {{ p.size }}</span></td>
                  <td><input v-model="p.refillPrice" type="number" min="0" step="0.01" class="form-control form-control-sm text-end" :disabled="!p.sell" :aria-label="`Presyo ng ${p.brand}`" /></td>
                </tr>
                <tr class="add-row">
                  <td><i class="bi bi-plus-circle text-primary"></i></td>
                  <td><input v-model="newAcc.brand" maxlength="40" class="form-control form-control-sm" placeholder="hal. Hose clamp" aria-label="Pangalan ng bagong accessory" /></td>
                  <td>
                    <div class="d-flex gap-1">
                      <input v-model="newAcc.refillPrice" type="number" min="0" step="0.01" class="form-control form-control-sm text-end" aria-label="Presyo ng bagong accessory" />
                      <button type="button" class="btn btn-sm btn-primary text-nowrap" :disabled="busy" @click="addAccessory">Idagdag</button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="small text-muted mt-2">{{ sellCount }} ang binebenta. Ang puhunan (cost) ay kusang makukuha sa Purchase Orders, o ilagay sa Products &amp; Pricing.</div>
        </template>

        <!-- 3. Paunang stock -->
        <template v-else-if="STEPS[step].key === 'stock'">
          <h6 class="fw-bold"><i class="bi bi-box-seam me-1 text-primary"></i>Ilan ang hawak mo ngayon?</h6>
          <p class="small text-muted mb-2">Bilangin ang <b>Full</b> (may laman) at <b>Empty</b> na tangke sa tindahan, at ang stock ng accessories. Itatala ito bilang "Paunang stock" sa Inventory.</p>
          <div v-if="!stock.length" class="alert alert-warning small py-2">Wala pang binebentang produkto. Bumalik sa nakaraang hakbang.</div>
          <div v-else class="table-responsive no-sticky">
            <table class="table table-sm align-middle small mb-0 setup-table">
              <thead class="table-light"><tr><th>Item</th><th class="text-end" style="width: 28%;">Full / Stock</th><th class="text-end" style="width: 28%;">Empty</th></tr></thead>
              <tbody>
                <tr v-for="r in stock" :key="r.product">
                  <td class="fw-semibold">{{ r.brand }} <span v-if="r.kind !== 'ACCESSORY' || r.size !== 'Standard'">{{ r.size }}</span>
                    <span v-if="r.kind === 'ACCESSORY'" class="badge text-bg-secondary ms-1">Accessory</span></td>
                  <td><input v-model="r.full" type="number" min="0" step="1" inputmode="numeric" class="form-control form-control-sm text-end" :aria-label="`Full ng ${r.brand} ${r.size}`" /></td>
                  <td>
                    <input v-if="r.kind !== 'ACCESSORY'" v-model="r.empty" type="number" min="0" step="1" inputmode="numeric" class="form-control form-control-sm text-end" :aria-label="`Empty ng ${r.brand} ${r.size}`" />
                    <span v-else class="text-muted d-block text-end">—</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="small text-muted mt-2">Pwedeng baguhin mamaya sa Inventory → Adjust, o idagdag sa pamamagitan ng Purchase Orders.</div>
        </template>

        <!-- 4. Mga feature -->
        <template v-else-if="STEPS[step].key === 'features'">
          <h6 class="fw-bold"><i class="bi bi-toggles me-1 text-primary"></i>Paano ka magbenta?</h6>
          <div class="form-check form-switch mb-3">
            <input id="wz-credit" v-model="feat.enableCredit" type="checkbox" class="form-check-input" role="switch" />
            <label for="wz-credit" class="form-check-label small"><b>Utang</b> — pwedeng hindi muna bayaran o kulang ang bayad; makikita sa Customers at Unsettled Sales.</label>
          </div>
          <div class="form-check form-switch mb-3">
            <input id="wz-inst" v-model="feat.enableInstallment" type="checkbox" class="form-check-input" role="switch" />
            <label for="wz-inst" class="form-check-label small"><b>Hulugan</b> — tangke na hinuhulugan buwan-buwan (may downpayment).</label>
          </div>
          <label class="form-label small fw-semibold" for="wz-cash">Panimulang pera sa kaha kada araw (panukli)</label>
          <div class="input-group input-group-sm" style="max-width: 220px;">
            <span class="input-group-text">₱</span>
            <input id="wz-cash" v-model="feat.defaultOpeningCash" type="number" min="0" step="0.01" class="form-control text-end" placeholder="0.00" />
          </div>
          <div class="form-text">Ginagamit sa Cash Count para malaman kung Tugma, Kulang o Sobra ang kaha. Ang iba pang setting (Swap ng ibang brand, QR, Giveaways…) ay nasa Settings.</div>
        </template>

        <!-- 5. Staff -->
        <template v-else-if="STEPS[step].key === 'staff'">
          <h6 class="fw-bold"><i class="bi bi-person-plus me-1 text-primary"></i>May cashier o tauhan ka ba? <span class="fw-normal text-muted small">(opsyonal)</span></h6>
          <p class="small text-muted mb-2">Gawan siya ng sariling account para makita kung sino ang nag-record ng bawat benta. May access siya sa Daily Sales, Sales Record, Cash Count at Customers (mababago sa Manage Users).</p>
          <div v-if="staffMsg" class="alert alert-success py-2 small"><i class="bi bi-check-circle me-1"></i>{{ staffMsg }}</div>
          <div class="row g-2 align-items-end">
            <div class="col-md-4"><label class="form-label small fw-semibold" for="wz-sname">Pangalan</label><input id="wz-sname" v-model="staff.fullName" maxlength="80" class="form-control form-control-sm" placeholder="hal. Maria" /></div>
            <div class="col-md-3"><label class="form-label small fw-semibold" for="wz-suser">Username</label><input id="wz-suser" v-model="staff.username" maxlength="40" autocapitalize="off" class="form-control form-control-sm" placeholder="maria" /></div>
            <div class="col-md-3"><label class="form-label small fw-semibold" for="wz-spass">Password</label><input id="wz-spass" v-model="staff.password" type="password" autocomplete="new-password" class="form-control form-control-sm" placeholder="min. 8 characters" /></div>
            <div class="col-md-2"><button type="button" class="btn btn-sm btn-primary w-100" :disabled="busy || !staff.username || !staff.password" @click="addStaff"><i class="bi bi-plus-lg me-1"></i>Gumawa</button></div>
          </div>
          <div v-if="users.length" class="mt-3 small">
            <div class="fw-semibold mb-1">Mga account</div>
            <span v-for="u in users" :key="u._id" class="badge text-bg-light border me-1 mb-1">{{ u.fullName || u.username }} · {{ u.role }}</span>
          </div>
        </template>

        <!-- 6. Tapos -->
        <template v-else>
          <div class="text-center py-2">
            <div class="display-6 text-success mb-2"><i class="bi bi-check-circle-fill"></i></div>
            <h5 class="fw-bold">Handa ka nang magbenta!</h5>
            <ul class="list-unstyled small text-muted mb-3">
              <li><i class="bi bi-tags me-1"></i>{{ sellCount }} produktong binebenta</li>
              <li><i class="bi bi-box-seam me-1"></i>{{ stockSet }} item na may paunang stock</li>
              <li><i class="bi bi-people me-1"></i>{{ users.length }} account</li>
            </ul>
            <div class="d-flex flex-wrap gap-2 justify-content-center">
              <button type="button" class="btn btn-primary fw-semibold" :disabled="busy" @click="finish('/pos')"><i class="bi bi-cart-check me-1"></i>Magbenta na</button>
              <button type="button" class="btn btn-outline-secondary" :disabled="busy" @click="finish('/dashboard')"><i class="bi bi-speedometer2 me-1"></i>Pumunta sa Dashboard</button>
            </div>
            <p class="small text-muted mt-3 mb-0">Susunod: itala ang mga invoice sa <b>Purchase Orders</b> para sa puhunan, at ang gastos sa <b>Daily Expenses</b>. Mabubuksan ulit ang wizard sa Settings.</p>
          </div>
        </template>
      </div>

      <div v-if="step < STEPS.length - 1" class="card-footer bg-white d-flex flex-wrap gap-2 align-items-center">
        <button type="button" class="btn btn-sm btn-light" :disabled="busy || step === 0" @click="back"><i class="bi bi-arrow-left me-1"></i>Bumalik</button>
        <button v-if="STEPS[step].key === 'staff'" type="button" class="btn btn-sm btn-link text-muted ms-auto" :disabled="busy" @click="skipStep">Wala, laktawan</button>
        <button v-else type="button" class="btn btn-sm btn-link text-muted ms-auto" :disabled="busy" @click="skipStep">Laktawan muna</button>
        <button type="button" class="btn btn-sm btn-primary fw-semibold" :disabled="busy" @click="STEPS[step].key === 'staff' ? skipStep() : next()">
          <span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>{{ STEPS[step].key === 'staff' ? "Susunod" : "I-save at Susunod" }}<i class="bi bi-arrow-right ms-1"></i>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.setup-steps li { position: relative; font-size: 0.75rem; color: var(--bs-secondary-color); }
.setup-steps .dot {
  display: inline-flex; align-items: center; justify-content: center; width: 2rem; height: 2rem; border-radius: 50%;
  background: var(--bs-light); border: 2px solid var(--bs-border-color); font-size: 0.9rem;
}
.setup-steps li.cur { color: var(--bs-primary); font-weight: 600; }
.setup-steps li.cur .dot { border-color: var(--bs-primary); background: var(--bs-primary); color: #fff; }
.setup-steps li.done .dot { border-color: var(--bs-success); background: var(--bs-success); color: #fff; }
.setup-steps .lbl { margin-top: 0.25rem; }
.setup-table input.form-control { min-width: 80px; }
.setup-table .add-row td { background: var(--bs-tertiary-bg); }
</style>
