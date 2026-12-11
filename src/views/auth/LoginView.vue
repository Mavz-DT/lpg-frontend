<script setup>
import { ref, computed, watch, onMounted } from "vue";
import { useRouter, useRoute } from "vue-router";
import { useAuthStore } from "../../stores/auth.js";
import api, { errMsg } from "../../services/api.js";
import { BRAND } from "../../config/brand.js";

const router = useRouter();
const route = useRoute();
const auth = useAuthStore();

const slug = ref(localStorage.getItem("lastBusinessId") || "");

// ===== Business ID: autofill mula sa mga approved na negosyo =====
// Lalabas lang ang suggestions pagkatapos ng 3 letra; ang Business ID na wala sa choices ay hindi tatanggapin.
// Blangko = Super Admin.
const MIN_BIZ = 3;
const bizSuggestions = ref([]);
const bizValid = ref("");      // ang Business ID na kumpirmadong approved
const bizChecking = ref(false);
const bizOpen = ref(false);
const bizActive = ref(-1);
const bizCheckErr = ref(false);
const normSlug = (v) => String(v || "").toLowerCase().trim();
const bizState = computed(() => {
  const s = normSlug(slug.value);
  if (!s) return "blank";
  if (bizChecking.value) return "checking";
  if (s.length < MIN_BIZ) return "short";
  return bizValid.value === s ? "ok" : "unknown";
});
let bizTimer = null;
let bizSeq = 0;
watch(slug, (v) => {
  const s = normSlug(v);
  clearTimeout(bizTimer);
  bizActive.value = -1;
  bizCheckErr.value = false;
  if (s.length < MIN_BIZ) { bizSuggestions.value = []; bizChecking.value = false; return; }
  bizChecking.value = true;
  bizTimer = setTimeout(async () => {
    const my = ++bizSeq;
    try {
      const { data } = await api.get("/auth/business-ids", { params: { q: s } });
      if (my !== bizSeq) return;
      bizSuggestions.value = data.rows;
      if (data.rows.some((r) => r.slug === s)) bizValid.value = s;
    } catch {
      if (my === bizSeq) { bizSuggestions.value = []; bizCheckErr.value = true; }
    } finally {
      if (my === bizSeq) bizChecking.value = false;
    }
  }, 250);
}, { immediate: true });
function pickBiz(r) {
  slug.value = r.slug;
  bizValid.value = r.slug;
  bizOpen.value = false;
  document.getElementById("uname")?.focus();
}
function onBizKey(e) {
  const list = bizSuggestions.value;
  if (!bizOpen.value || !list.length) return;
  if (e.key === "ArrowDown") { e.preventDefault(); bizActive.value = (bizActive.value + 1) % list.length; }
  else if (e.key === "ArrowUp") { e.preventDefault(); bizActive.value = (bizActive.value - 1 + list.length) % list.length; }
  else if (e.key === "Enter" && bizActive.value >= 0) { e.preventDefault(); pickBiz(list[bizActive.value]); }
  else if (e.key === "Escape") bizOpen.value = false;
}
const onBizBlur = () => setTimeout(() => { bizOpen.value = false; }, 150);
// Pula lang kapag sarado na ang listahan (o walang tugma) — hindi habang pumipili pa
const bizShowInvalid = computed(() => bizState.value === "unknown" && !(bizOpen.value && bizSuggestions.value.length));
const username = ref("");
const password = ref("");
const showPassword = ref(false);
const error = ref("");
const loading = ref(false);

// Bakit na-logout (galing sa redirect)
const reasonMsg = computed(() => ({
  "3am": "Natapos na ang araw (3:00 AM). Mag-login ulit para sa bagong araw.",
  password: "Napalitan ang password. Mag-login gamit ang bagong password.",
  inactivity: "Na-logout ka dahil sa inactivity. Mag-login ulit.",
}[route.query.reason] || ""));

// ===== Christmas edition ng background: Dec 1 – Jan 6 (oras sa Pilipinas), kusang bumabalik pagkatapos.
// Pang-preview anumang araw: /login?season=xmas (o ?season=none para sa karaniwan).
const isChristmas = (() => {
  const q = route.query.season;
  if (q === "xmas") return true;
  if (q === "none") return false;
  const [, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date()).split("-").map(Number);
  return m === 12 || (m === 1 && d <= 6);
})();

// Background kada brand (config/brand.js): CSS variables na ginagamit ng .login-bg
const bgVars = Object.fromEntries([
  ["--bg-l1280", BRAND.bgDir, "bg-landscape-1280.webp"],
  ["--bg-l1920", BRAND.bgDir, "bg-landscape-1920.webp"],
  ["--bg-p720", BRAND.bgDir, "bg-portrait-720.webp"],
  ["--bg-p1080", BRAND.bgDir, "bg-portrait-1080.webp"],
  ["--xm-l1280", BRAND.xmasDir, "bg-xmas-landscape-1280.webp"],
  ["--xm-l1920", BRAND.xmasDir, "bg-xmas-landscape-1920.webp"],
  ["--xm-p720", BRAND.xmasDir, "bg-xmas-portrait-720.webp"],
  ["--xm-p1080", BRAND.xmasDir, "bg-xmas-portrait-1080.webp"],
].map(([k, dir, file]) => [k, `url("${dir}/${file}")`]));

// ===== Server connection gate (Render free tier cold start) =====
const connected = ref(false);
const waking = ref(false);
// Ipakita muna ang buong background bago ang login card: hindi bababa sa 4 segundo
// (bilang mula nang ma-load ang larawan), AT hanggang hindi pa naka-connect sa server.
const MIN_SHOW_MS = 4000;
const introDone = ref(false);
const ready = computed(() => connected.value && introDone.value);
function startIntro() {
  let started = false;
  const go = () => { if (started) return; started = true; setTimeout(() => { introDone.value = true; }, MIN_SHOW_MS); };
  // Ang larawang ginagamit ng .login-bg sa screen na ito (landscape/portrait)
  const el = document.querySelector(".login-bg");
  const m = el && getComputedStyle(el).backgroundImage.match(/url\("?(.*?)"?\)/);
  if (!m) return go();
  const img = new Image();
  img.onload = go;
  img.onerror = go;
  img.src = m[1];
  setTimeout(go, 3000); // mabagal ang net: huwag nang hintayin nang matagal ang larawan
}

async function pingServer() {
  try {
    await api.get("/health", { timeout: 8000 });
    return true;
  } catch (e) {
    return !!e.response; // may sagot (kahit error status) = gising na
  }
}

async function connect() {
  let attempts = 0;
  while (!connected.value) {
    if (await pingServer()) { connected.value = true; break; }
    attempts++;
    if (attempts >= 2) waking.value = true;
    await new Promise((r) => setTimeout(r, 2500));
  }
  // Mga announcement para sa login page (global, showOnLogin)
  try { loginAnnouncements.value = (await api.get("/announcements/login")).data; } catch { /* hindi kritikal */ }
}
const loginAnnouncements = ref([]);
const ANN_CLS = { INFO: "alert-info", WARNING: "alert-warning", MAINTENANCE: "alert-secondary", URGENT: "alert-danger", UPDATE: "alert-primary" };

async function handleLogin() {
  error.value = "";
  if (bizState.value !== "blank" && bizState.value !== "ok") {
    error.value = bizState.value === "checking" ? "Sandali, chine-check pa ang Business ID." : "Piliin ang Business ID mula sa listahan (approved na negosyo lang).";
    return;
  }
  if (!username.value || !password.value) {
    error.value = "Punan ang username at password.";
    return;
  }
  loading.value = true;
  try {
    await auth.login({ slug: slug.value, username: username.value, password: password.value });
    localStorage.setItem("lastBusinessId", slug.value.toLowerCase().trim());
    const target = typeof route.query.redirect === "string" ? route.query.redirect : null;
    let dest = auth.isSuperAdmin ? "/superadmin" : target || (auth.isRider ? "/deliveries" : "/dashboard");
    if (!auth.isSuperAdmin && !target) {
      // Gaya ng WRS: kapag may active na paalala mula sa admin, doon muna
      try { if ((await api.get("/reminders/active")).data.length) dest = "/reminders"; } catch { /* hindi kritikal */ }
    }
    router.replace(dest);
  } catch (e) {
    error.value = errMsg(e, "Hindi maka-login.");
  } finally {
    loading.value = false;
  }
}

onMounted(() => { startIntro(); connect(); });
</script>

<template>
  <div class="login-bg" :class="{ xmas: isChristmas }" :style="bgVars">
    <!-- Connecting gate -->
    <div v-if="!ready" class="connect-box" role="status" aria-live="polite">
      <div class="spinner-border spinner-border-sm text-light me-2"></div>
      <span class="fw-semibold">{{ connected ? "Handa na…" : "Connecting to server…" }}</span>
      <div v-if="waking && !connected" class="small opacity-75 mt-1 w-100">
        Ginigising pa ang server. Maaaring umabot ng 30–60 segundo sa unang bukas.
      </div>
    </div>

    <div v-else class="w-100 login-wrap" style="max-width: 420px;">
      <div v-for="a in loginAnnouncements" :key="a._id" class="alert py-2 px-3 shadow-sm mb-2 small" :class="ANN_CLS[a.type]">
        <strong>{{ a.title }}</strong><div v-if="a.body" style="white-space: pre-line;">{{ a.body }}</div>
      </div>
      <div v-if="reasonMsg"
        class="alert alert-warning d-flex align-items-center gap-2 py-2 px-3 shadow-sm mb-3">
        <i class="bi bi-clock-history fs-5"></i>
        <div class="small">{{ reasonMsg }}</div>
      </div>

      <div class="glass-card">
        <div class="glass-head text-center py-4">
          <img v-if="BRAND.wordmark" :src="BRAND.wordmark" alt="LPG Ally" class="login-wordmark" width="720" height="240" />
          <img v-else :src="BRAND.logo" alt="" class="login-logo" width="64" height="64" />
          <h5 class="fw-bold mb-0 mt-2">LPG Management System</h5>
          <small class="opacity-75">Sign in to your account</small>
        </div>

        <form class="card-body p-4" @submit.prevent="handleLogin">
          <div v-if="error" class="alert alert-danger py-2 text-center small">
            <i class="bi bi-exclamation-triangle me-1"></i>{{ error }}
          </div>

          <div class="mb-3">
            <label class="form-label small fw-semibold" for="bizid">
              Business ID
              <span class="text-muted fw-normal small">(iwanang blangko kung Super Admin)</span>
            </label>
            <div class="position-relative">
              <div class="input-group">
                <span class="input-group-text"><i class="bi bi-building"></i></span>
                <input id="bizid" v-model="slug" type="text" class="form-control"
                  :class="{ 'is-valid': bizState === 'ok', 'is-invalid': bizShowInvalid }"
                  placeholder="hal. juan-lpg" autocapitalize="none" autocomplete="off" spellcheck="false"
                  role="combobox" aria-autocomplete="list" aria-controls="bizList" :aria-expanded="bizOpen && bizSuggestions.length > 0"
                  @focus="bizOpen = true" @input="bizOpen = true" @blur="onBizBlur" @keydown="onBizKey" />
                <span v-if="bizState === 'checking'" class="input-group-text"><span class="spinner-border spinner-border-sm"></span></span>
              </div>
              <ul v-if="bizOpen && bizSuggestions.length && bizState !== 'ok'" id="bizList" class="list-group biz-list shadow" role="listbox">
                <li v-for="(r, i) in bizSuggestions" :key="r.slug" class="list-group-item list-group-item-action py-2"
                  :class="{ active: i === bizActive }" role="option" :aria-selected="i === bizActive" @mousedown.prevent="pickBiz(r)">
                  <div class="fw-semibold small">{{ r.slug }}</div>
                  <div class="small opacity-75">{{ r.name }}</div>
                </li>
              </ul>
            </div>
            <div v-if="bizState === 'short'" class="form-text">Mag-type ng kahit 3 letra para lumabas ang mga Business ID.</div>
            <div v-else-if="bizShowInvalid" class="small text-danger mt-1">
              {{ bizCheckErr ? "Hindi ma-check ang Business ID. Subukan ulit." : "Wala sa listahan ang Business ID na ito (o hindi pa approved). Piliin mula sa suggestions." }}
            </div>
          </div>

          <div class="mb-3">
            <label class="form-label small fw-semibold" for="uname">
              Username <span class="text-danger">*</span>
            </label>
            <div class="input-group">
              <span class="input-group-text"><i class="bi bi-person"></i></span>
              <input id="uname" v-model="username" type="text" class="form-control"
                placeholder="Username" autocapitalize="none" autocomplete="username" />
            </div>
          </div>

          <div class="mb-4">
            <label class="form-label small fw-semibold" for="pword">
              Password <span class="text-danger">*</span>
            </label>
            <div class="input-group">
              <span class="input-group-text"><i class="bi bi-lock"></i></span>
              <input id="pword" v-model="password" :type="showPassword ? 'text' : 'password'"
                class="form-control" placeholder="Password" autocomplete="current-password" />
              <button class="btn btn-outline-secondary" type="button"
                :aria-label="showPassword ? 'Itago ang password' : 'Ipakita ang password'"
                @click="showPassword = !showPassword">
                <i :class="showPassword ? 'bi bi-eye-slash' : 'bi bi-eye'"></i>
              </button>
            </div>
          </div>

          <button type="submit" class="btn btn-primary w-100 fw-semibold" :disabled="loading || !['blank', 'ok'].includes(bizState)">
            <template v-if="loading">
              <span class="spinner-border spinner-border-sm me-2"></span>Logging in…
            </template>
            <template v-else>
              <i class="bi bi-box-arrow-in-right me-2"></i>Login
            </template>
          </button>

          <div class="text-center mt-3 small">
            Bagong negosyo? <router-link to="/register" class="fw-semibold">Mag-register dito</router-link>
          </div>
          <hr class="my-3 opacity-25">
          <div class="text-center">
            <small class="text-muted">© 2026 Designed by: {{ BRAND.designer }}</small>
          </div>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Background: landscape (16:9) at portrait (9:16) — optimized WebP sa /public/images
   (mga orihinal na .jpg ay ~4MB; hindi ginagamit dito para mabilis sa mobile data) */
.login-bg {
  position: relative;
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  background-color: #0b1f2a;
  background-position: center;
  background-size: cover;
  background-repeat: no-repeat;
  /* Mga larawan kada brand: CSS variables mula sa config/brand.js (tingnan ang bgVars) */
  background-image: var(--bg-l1280);
}
@media (min-width: 1400px) { .login-bg { background-image: var(--bg-l1920); } }
@media (orientation: portrait) { .login-bg { background-image: var(--bg-p720); } }
@media (orientation: portrait) and (min-width: 600px) { .login-bg { background-image: var(--bg-p1080); } }
/* Christmas edition (Dec 1 – Jan 6) — parehong laki/orientation, ibang larawan */
.login-bg.xmas { background-color: #0d1b3a; background-image: var(--xm-l1280); }
@media (min-width: 1400px) { .login-bg.xmas { background-image: var(--xm-l1920); } }
@media (orientation: portrait) { .login-bg.xmas { background-image: var(--xm-p720); } }
@media (orientation: portrait) and (min-width: 600px) { .login-bg.xmas { background-image: var(--xm-p1080); } }
/* Bahagyang dilim para mabasa ang card sa makulay na larawan */
.login-bg::before { content: ""; position: absolute; inset: 0; background: linear-gradient(rgba(5, 15, 25, 0.15), rgba(5, 15, 25, 0.35)); pointer-events: none; }
.login-bg > * { position: relative; }
/* Malapad na screen: ilagay ang card sa kaliwa para kita ang tindahan sa larawan */
@media (orientation: landscape) and (min-width: 992px) {
  .login-bg { justify-content: flex-start; padding-left: 6vw; }
}
/* Portrait: ilapit ang card sa ibaba para kita ang karatula sa itaas */
@media (orientation: portrait) and (max-width: 599px) {
  .login-bg { align-items: flex-end; padding-bottom: 1.25rem; }
  .glass-head { padding-top: 0.9rem !important; padding-bottom: 0.9rem !important; }
}
.login-logo { width: 64px; height: 64px; border-radius: 16px; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.3); }
/* Malapad na logo ng brand (hal. LPG Ally) — puti ang background ng larawan */
.login-wordmark { display: block; width: min(100%, 300px); height: auto; margin: 0 auto; border-radius: 12px; box-shadow: 0 2px 10px rgba(0, 0, 0, 0.25); }
/* Maliit na spinner sa ibaba — para kita ang buong larawan habang naghihintay */
.connect-box {
  position: absolute !important;
  left: 50%;
  bottom: calc(1.5rem + env(safe-area-inset-bottom, 0px));
  transform: translateX(-50%);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  max-width: min(340px, calc(100vw - 2rem));
  background: rgba(0, 0, 0, 0.35);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.25);
  border-radius: 1rem;
  color: #fff;
  padding: 0.6rem 1.1rem;
  font-size: 0.9rem;
  text-align: center;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.3);
}
.glass-card {
  background: rgba(255, 255, 255, 0.6);
  backdrop-filter: blur(20px) saturate(150%);
  -webkit-backdrop-filter: blur(20px) saturate(150%);
  border: 1px solid rgba(255, 255, 255, 0.6);
  border-radius: 1.25rem;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.28);
  /* visible: para hindi maputol ang dropdown ng Business ID; ang header ang may sariling rounded na sulok */
  overflow: visible;
}
.biz-list {
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  z-index: 20;
  margin-top: 2px;
  max-height: 260px;
  overflow-y: auto;
  cursor: pointer;
}
.glass-head {
  border-radius: 1.25rem 1.25rem 0 0;
  background: rgba(13, 110, 253, 0.85);
  color: #fff;
}
.glass-card :deep(.form-control),
.glass-card :deep(.input-group-text) {
  background-color: rgba(255, 255, 255, 0.85);
}
.login-wrap { animation: cardIn 0.35s ease; }
@keyframes cardIn {
  from { transform: translateY(16px); opacity: 0; }
  to { transform: translateY(0); opacity: 1; }
}
</style>
