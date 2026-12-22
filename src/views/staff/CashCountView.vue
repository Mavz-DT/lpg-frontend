<script setup>
// ============================================================================
// Daily Cash Reconciliation (Cash Count) — isang bilang kada araw.
//  1) Panimulang pera (beginning balance / panukli) sa umaga
//  2) Bilangin ang kaha sa pagsara (kada denomination o kabuuan lang)
//  Dapat na laman = panimula + cash na pumasok − cash na lumabas → Tugma / Kulang / Sobra
// Gumagana kahit offline: tantiya mula sa huling datos + offline na benta; ipinapadala pagbalik ng net.
// ============================================================================
import { ref, reactive, computed, watch, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import CashDrawerButton from "../../components/CashDrawerButton.vue";
import AppModal from "../../components/AppModal.vue";
import { formatPeso } from "../../composables/useMoney.js";
import { businessDay } from "../../utils/phTime.js";
import { offline, cacheCashDay, offlineCashDay, queueCashCount, isNetworkError } from "../../offline/sync.js";

const auth = useAuthStore();
const today = businessDay();
const day = ref(today);
const data = ref(null);
const loading = ref(true);
const error = ref("");
const saving = ref("");
const saved = ref("");
const showEdits = ref(false);

const form = reactive({ opening: "", mode: "denoms", qty: {}, total: "", note: "" });
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const denomLabel = (v) => (v < 1 ? `${Math.round(v * 100)}¢` : `₱${v.toLocaleString("en-PH")}`);
const isToday = computed(() => day.value === today);
const canEdit = computed(() => auth.isAdmin || isToday.value);

function fill(d) {
  data.value = d;
  form.opening = d.opening ?? 0;
  form.qty = Object.fromEntries((d.denoms || []).map((v) => [v, ""]));
  for (const x of d.denominations || []) form.qty[x.v] = x.n;
  form.mode = d.counted !== null && !(d.denominations || []).length ? "total" : "denoms";
  form.total = d.counted ?? "";
  form.note = d.note || "";
}

async function load() {
  loading.value = true;
  error.value = "";
  saved.value = "";
  try {
    if (!offline.online && isToday.value) throw Object.assign(new Error("offline"), { isAxiosError: true });
    const d = (await api.get(`/cash-count/${day.value}`)).data;
    fill(d);
    if (isToday.value) cacheCashDay(auth, d).catch(() => {});
  } catch (e) {
    if (isNetworkError(e) && isToday.value) {
      const d = await offlineCashDay(auth, day.value);
      if (d) fill(d);
      else error.value = "Walang internet at wala pang kopya ng datos sa device. Buksan muna ito habang may internet.";
    } else error.value = errMsg(e);
  } finally {
    loading.value = false;
  }
}
watch(day, load);
// Pagkatapos maipadala ang offline na benta at bilang (pagbalik ng internet) → kunin ang huling resulta
watch(() => offline.syncing, (s, was) => { if (was && !s && offline.online && (data.value?.estimate || data.value?.pending)) load(); });
onMounted(load);

const fromDenoms = computed(() => r2((data.value?.denoms || []).reduce((t, v) => t + v * (Number(form.qty[v]) || 0), 0)));
const counted = computed(() => {
  if (form.mode === "denoms") return Object.values(form.qty).some((n) => n !== "" && n !== null) ? fromDenoms.value : null;
  return form.total === "" || form.total === null ? null : r2(form.total);
});
const opening = computed(() => r2(form.opening));
const expected = computed(() => (data.value ? r2(opening.value + data.value.cashOnHand) : 0));
const diff = computed(() => (counted.value === null ? null : r2(counted.value - expected.value)));
const result = computed(() => {
  if (diff.value === null) return { cls: "secondary", icon: "bi-hourglass", text: "Hindi pa nabibilang" };
  if (diff.value === 0) return { cls: "success", icon: "bi-check-circle-fill", text: "Tugma" };
  if (diff.value < 0) return { cls: "danger", icon: "bi-exclamation-triangle-fill", text: `Kulang ${formatPeso(-diff.value)}` };
  return { cls: "warning", icon: "bi-plus-circle-fill", text: `Sobra ${formatPeso(diff.value)}` };
});
const needNote = computed(() => diff.value !== null && diff.value !== 0 && !form.note.trim());
// Naka-save na resulta (live mula sa server — puwedeng magbago kapag may benta pagkatapos ng bilang)
const savedStatus = computed(() => data.value && !data.value.estimate && data.value.counted !== null ? data.value.status : null);

async function send(body, what) {
  saving.value = what;
  error.value = "";
  saved.value = "";
  try {
    if (!offline.online) throw Object.assign(new Error("offline"), { isAxiosError: true });
    const d = (await api.put(`/cash-count/${day.value}`, body)).data;
    fill(d);
    if (isToday.value) cacheCashDay(auth, d).catch(() => {});
    saved.value = what === "opening" ? "Na-save ang panimulang pera." : "Na-save ang bilang.";
  } catch (e) {
    if (isNetworkError(e) && isToday.value) {
      await queueCashCount(auth, day.value, body);
      const d = await offlineCashDay(auth, day.value);
      if (d) fill(d);
      saved.value = "Na-save sa device (offline). Kusang ipapadala pagbalik ng internet.";
    } else error.value = errMsg(e);
  } finally {
    saving.value = "";
  }
}
const saveOpening = () => send({ opening: opening.value }, "opening");
function saveCount() {
  if (counted.value === null) { error.value = "Ilagay ang nabilang."; return; }
  if (needNote.value) { error.value = "Ilagay ang paliwanag kung bakit may kulang o sobra."; return; }
  const body = { opening: opening.value, note: form.note.trim() };
  if (form.mode === "denoms") body.denominations = (data.value.denoms || []).map((v) => ({ v, n: Number(form.qty[v]) || 0 })).filter((x) => x.n > 0);
  else body.counted = counted.value;
  if (form.mode === "denoms" && !body.denominations.length) { delete body.denominations; body.counted = 0; }
  send(body, "count");
}
// ===== Kinuha ng may-ari (personal): bawas sa kaha, hindi gastos =====
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);
const draw = reactive({ amount: "", note: "", clientId: newId() });
const draws = computed(() => data.value?.draws || []);
const voiding = reactive({ d: null, reason: "", err: "" });
// Kaha lang ang ina-update; hindi binubura ang tina-type na bilang at paliwanag
const applyDraws = (d) => {
  for (const k of ["cashIn", "cashOut", "ownerDraw", "cashOnHand", "expected", "diff", "status", "draws"]) data.value[k] = d[k];
  if (isToday.value) cacheCashDay(auth, d).catch(() => {});
};
async function addDraw() {
  saving.value = "draw";
  error.value = "";
  saved.value = "";
  try {
    applyDraws((await api.post(`/cash-count/${day.value}/draws`, { amount: Number(draw.amount), note: draw.note.trim(), clientId: draw.clientId })).data);
    saved.value = `Naitala: ${formatPeso(Number(draw.amount))} na kinuha ng may-ari. Bawas sa kaha, hindi kasama sa gastos.`;
    Object.assign(draw, { amount: "", note: "", clientId: newId() });
  } catch (e) {
    error.value = isNetworkError(e) ? "Kailangan ng internet para itala ang kinuha ng may-ari." : errMsg(e);
  } finally {
    saving.value = "";
  }
}
async function voidDraw() {
  saving.value = "void";
  voiding.err = "";
  try {
    applyDraws((await api.post(`/cash-count/draws/${voiding.d._id}/void`, { reason: voiding.reason.trim() })).data);
    voiding.d = null;
    saved.value = "Na-void. Naibalik sa Dapat na laman ng kaha.";
  } catch (e) {
    voiding.err = errMsg(e);
  } finally {
    saving.value = "";
  }
}
const fmt = (d) => (d ? new Date(d).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" }) : "");
const STATUS = { MATCH: ["success", "Tugma"], SHORT: ["danger", "Kulang"], OVER: ["warning", "Sobra"] };
</script>

<template>
  <div class="cash-count">
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold text-primary mb-0"><i class="bi bi-calculator me-2"></i>Cash Count</h5>
        <div class="small text-muted">Bilangin ang kaha at tingnan kung may kulang o sobra</div>
      </div>
      <div class="d-flex align-items-center gap-2">
        <label class="small text-muted" for="ccDay">Araw</label>
        <input id="ccDay" v-model="day" type="date" class="form-control form-control-sm" style="width: 150px;" :max="today" :disabled="!auth.isAdmin" />
      </div>
    </div>

    <div v-if="data?.estimate" class="alert alert-warning py-2 small d-flex gap-2">
      <i class="bi bi-wifi-off mt-1"></i>
      <div>
        <b>Offline — tantiya lang ito.</b> Batay sa huling datos mula sa server{{ data.baseAsOf ? ` (${fmt(data.baseAsOf)})` : "" }}<template v-if="data.offlineSales"> at sa {{ data.offlineSales }} offline na benta sa device</template>.
        Ang server ang magbibigay ng huling resulta pagbalik ng internet.
        <div v-if="!data.hasBase" class="mt-1">Wala pang kopya ng datos ngayong araw, kaya ang mga benta lang sa device ang kasama.</div>
      </div>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="saved" class="alert alert-success py-2 small"><i class="bi bi-check2-circle me-1"></i>{{ saved }}</div>

    <div v-if="loading" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
    <div v-else-if="data" class="row g-3">
      <div class="col-lg-7">
        <!-- 1. Panimulang pera -->
        <div class="card border-0 shadow-sm mb-3">
          <div class="card-body">
            <div class="fw-semibold mb-1"><span class="step">1</span>Panimulang pera sa kaha</div>
            <div class="small text-muted mb-2">Ang perang nasa kaha bago magbenta (panukli). Hindi ito benta.</div>
            <div class="d-flex flex-wrap gap-2 align-items-center">
              <div class="input-group" style="max-width: 220px;">
                <span class="input-group-text">₱</span>
                <input v-model="form.opening" type="number" min="0" step="0.01" inputmode="decimal" class="form-control" aria-label="Panimulang pera" :disabled="!canEdit" />
              </div>
              <button class="btn btn-outline-primary" :disabled="!canEdit || !!saving" @click="saveOpening">
                <span v-if="saving === 'opening'" class="spinner-border spinner-border-sm me-1"></span>I-save
              </button>
              <span v-if="!data.openingSet" class="small text-muted">Default mula sa Settings</span>
            </div>
          </div>
        </div>

        <!-- Kinuha ng may-ari -->
        <div class="card border-0 shadow-sm mb-3">
          <div class="card-body">
            <div class="fw-semibold mb-1"><i class="bi bi-person-down me-2 text-primary"></i>Kinuha ng may-ari (personal)</div>
            <div class="small text-muted mb-2">Perang kinuha sa kaha para sa personal na gamit. Bawas sa kaha, pero <b>hindi gastos</b> kaya hindi nababawasan ang kita. Ang gastos ng negosyo ay sa Daily Expenses.</div>
            <form v-if="canEdit" class="row g-2 align-items-end" @submit.prevent="addDraw">
              <div class="col-5 col-sm-4">
                <label class="form-label small mb-1" for="drawAmt">Halaga</label>
                <div class="input-group"><span class="input-group-text">₱</span><input id="drawAmt" v-model="draw.amount" type="number" min="0.01" step="0.01" inputmode="decimal" class="form-control" /></div>
              </div>
              <div class="col-7 col-sm-5">
                <label class="form-label small mb-1" for="drawNote">Para saan</label>
                <input id="drawNote" v-model="draw.note" type="text" maxlength="120" class="form-control" placeholder="Hal. pang-grocery" />
              </div>
              <div class="col-12 col-sm-3">
                <button type="submit" class="btn btn-outline-primary w-100" :disabled="!!saving || !offline.online || !(Number(draw.amount) > 0) || draw.note.trim().length < 2">
                  <span v-if="saving === 'draw'" class="spinner-border spinner-border-sm me-1"></span>Itala
                </button>
              </div>
            </form>
            <CashDrawerButton v-if="canEdit" class="mt-2" label="Buksan ang drawer" reason="Kinuha ng may-ari" />
            <div v-if="!offline.online" class="small text-warning-emphasis mt-2"><i class="bi bi-wifi-off me-1"></i>Kailangan ng internet para magtala nito.</div>
            <ul v-if="draws.length" class="list-unstyled small mb-0 mt-3">
              <li v-for="d in draws" :key="d._id" class="d-flex align-items-start gap-2 border-top py-2">
                <div class="flex-grow-1" :class="{ 'text-muted': d.voided }">
                  <span :class="{ 'text-decoration-line-through': d.voided }"><b>{{ formatPeso(d.amount) }}</b> · {{ d.note }}</span>
                  <div class="text-muted">Itinala ni {{ d.createdByName }}, {{ fmt(d.createdAt) }}</div>
                  <div v-if="d.voided">Void ni {{ d.voidedByName }}: {{ d.voidReason }}</div>
                </div>
                <button v-if="auth.isAdmin && !d.voided" type="button" class="btn btn-sm btn-outline-danger" :disabled="!!saving || !offline.online" @click="Object.assign(voiding, { d, reason: '', err: '' })">Void</button>
              </li>
              <li class="d-flex justify-content-between border-top pt-2 fw-bold"><span>Kabuuan</span><span>{{ formatPeso(data.ownerDraw || 0) }}</span></li>
            </ul>
          </div>
        </div>

        <!-- 2. Bilang -->
        <div class="card border-0 shadow-sm">
          <div class="card-body">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
              <div class="fw-semibold"><span class="step">2</span>Bilangin ang kaha</div>
              <div class="btn-group btn-group-sm" role="group" aria-label="Paraan ng pagbilang">
                <button class="btn" :class="form.mode === 'denoms' ? 'btn-primary' : 'btn-outline-primary'" @click="form.mode = 'denoms'">Kada denomination</button>
                <button class="btn" :class="form.mode === 'total' ? 'btn-primary' : 'btn-outline-primary'" @click="form.mode = 'total'">Kabuuan lang</button>
              </div>
            </div>
            <div v-if="form.mode === 'denoms'">
              <div class="denoms">
                <div v-for="v in data.denoms" :key="v" class="d-flex align-items-center gap-2">
                  <span class="denom-label">{{ denomLabel(v) }}</span>
                  <span class="text-muted">×</span>
                  <input v-model="form.qty[v]" type="number" min="0" step="1" inputmode="numeric" class="form-control form-control-sm text-end" style="width: 80px;" :aria-label="`Ilan ang ${denomLabel(v)}`" :disabled="!canEdit" />
                  <span class="ms-auto small text-nowrap" :class="Number(form.qty[v]) ? 'fw-semibold' : 'text-muted'">{{ formatPeso(v * (Number(form.qty[v]) || 0)) }}</span>
                </div>
              </div>
              <div class="d-flex justify-content-between border-top mt-2 pt-2 fw-bold"><span>Kabuuan</span><span>{{ formatPeso(fromDenoms) }}</span></div>
            </div>
            <div v-else class="input-group" style="max-width: 260px;">
              <span class="input-group-text">₱</span>
              <input v-model="form.total" type="number" min="0" step="0.01" inputmode="decimal" class="form-control" placeholder="Nabilang na pera" aria-label="Nabilang na pera" :disabled="!canEdit" />
            </div>
          </div>
        </div>
      </div>

      <!-- Buod -->
      <div class="col-lg-5">
        <div class="card border-0 shadow-sm">
          <div class="card-body">
            <div class="fw-semibold mb-2"><i class="bi bi-receipt me-1 text-primary"></i>Buod ng kaha · {{ day }}</div>
            <table class="table table-sm small mb-2">
              <tbody>
                <tr><td>Panimulang pera</td><td class="text-end">{{ formatPeso(opening) }}</td></tr>
                <tr><td>+ Cash na pumasok <div class="text-muted" style="font-size: 0.7rem;">benta, bayad sa utang, hulog, remit ng rider</div></td><td class="text-end text-success">{{ formatPeso(data.cashIn) }}</td></tr>
                <tr><td>− Cash na lumabas <div class="text-muted" style="font-size: 0.7rem;">refund, supplier, expenses, bills, sahod/bale mula sa kaha, kinuha ng may-ari</div><div v-if="data.ownerDraw" class="small">Kinuha ng may-ari: {{ formatPeso(data.ownerDraw) }}</div></td><td class="text-end text-danger">{{ formatPeso(data.cashOut) }}</td></tr>
                <tr class="fw-bold"><td>= Dapat na laman</td><td class="text-end">{{ formatPeso(expected) }}</td></tr>
                <tr class="fw-bold"><td>Nabilang</td><td class="text-end">{{ counted === null ? "—" : formatPeso(counted) }}</td></tr>
              </tbody>
            </table>
            <div class="result rounded-3 p-3 text-center mb-3" :class="`text-bg-${result.cls}`" role="status">
              <i :class="['bi', result.icon, 'me-1']"></i><span class="fs-5 fw-bold">{{ result.text }}</span>
            </div>
            <label class="form-label small fw-semibold mb-1" for="ccNote">Paliwanag <span v-if="diff !== null && diff !== 0" class="text-danger">(kailangan kapag may kulang o sobra)</span></label>
            <textarea id="ccNote" v-model="form.note" rows="2" maxlength="300" class="form-control form-control-sm mb-2" :class="{ 'is-invalid': needNote && error }"
              placeholder="Hal. kulang ng sukli, hindi na-encode na benta…" :disabled="!canEdit"></textarea>
            <button class="btn btn-primary w-100" :disabled="!canEdit || !!saving || counted === null" @click="saveCount">
              <span v-if="saving === 'count'" class="spinner-border spinner-border-sm me-1"></span><i v-else class="bi bi-check2-circle me-1"></i>I-save ang bilang
            </button>
            <div v-if="!canEdit" class="small text-muted mt-2">ADMIN lang ang puwedeng mag-edit ng lumang araw.</div>

            <div v-if="data.pending" class="small text-warning-emphasis mt-2"><i class="bi bi-cloud-arrow-up me-1"></i>Naka-save sa device; ipapadala pa.</div>
            <div v-else-if="data.countedAt" class="small text-muted mt-2">
              Binilang ni <b>{{ data.countedByName }}</b>, {{ fmt(data.countedAt) }}<template v-if="data.offline"> (offline)</template>.
              <template v-if="savedStatus && data.expectedAtCount !== null && data.expectedAtCount !== data.expected">
                <div class="text-warning-emphasis mt-1"><i class="bi bi-info-circle me-1"></i>Nagbago ang dapat na laman mula noong binilang ({{ formatPeso(data.expectedAtCount) }} → {{ formatPeso(data.expected) }}), hal. may benta o void pagkatapos.</div>
              </template>
            </div>
            <div v-if="savedStatus" class="mt-2 small">Naka-save: <span class="badge" :class="`text-bg-${STATUS[savedStatus][0]}`">{{ STATUS[savedStatus][1] + (data.diff ? ` ${formatPeso(Math.abs(data.diff))}` : "") }}</span></div>
          </div>
        </div>

        <div v-if="data.edits?.length" class="card border-0 shadow-sm mt-3">
          <div class="card-body py-2">
            <button class="btn btn-link btn-sm p-0 text-decoration-none" @click="showEdits = !showEdits">
              <i :class="['bi', showEdits ? 'bi-chevron-up' : 'bi-chevron-down', 'me-1']"></i>Kasaysayan ({{ data.edits.length }})
            </button>
            <ul v-if="showEdits" class="list-unstyled small mb-0 mt-2">
              <li v-for="(e, i) in data.edits" :key="i" class="border-top py-1">
                <span class="text-muted">{{ fmt(e.at) }} · {{ e.byName }}<template v-if="e.offline"> (offline)</template></span><br />
                Panimula {{ formatPeso(e.opening || 0) }}<template v-if="e.counted !== null && e.counted !== undefined"> · Nabilang {{ formatPeso(e.counted) }} · Dapat noon {{ formatPeso(e.expected || 0) }}</template>
                <div v-if="e.note" class="text-muted fst-italic">“{{ e.note }}”</div>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>

    <AppModal v-if="voiding.d" title="I-void ang kinuha ng may-ari" icon="bi-x-octagon" @close="voiding.d = null">
      <div v-if="voiding.err" class="alert alert-danger py-2 small">{{ voiding.err }}</div>
      <p class="small mb-2">{{ formatPeso(voiding.d.amount) }} · {{ voiding.d.note }}. Ibabalik ito sa Dapat na laman ng kaha.</p>
      <label class="form-label small fw-semibold" for="drawWhy">Dahilan</label>
      <input id="drawWhy" v-model="voiding.reason" type="text" maxlength="200" class="form-control form-control-sm" placeholder="Hal. mali ang halaga" />
      <template #footer>
        <button class="btn btn-light btn-sm" @click="voiding.d = null">Cancel</button>
        <button class="btn btn-danger btn-sm" :disabled="!!saving || voiding.reason.trim().length < 3" @click="voidDraw">I-void</button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
.step { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; border-radius: 50%; background: var(--bs-primary); color: #fff; font-size: 0.75rem; margin-right: 0.5rem; }
.denoms { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 0.4rem 1.25rem; }
.denom-label { width: 58px; font-weight: 600; font-size: 0.875rem; }
</style>
