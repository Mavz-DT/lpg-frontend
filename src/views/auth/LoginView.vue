<script setup>
import { ref, computed, onMounted } from "vue";
import { useRouter, useRoute } from "vue-router";
import { useAuthStore } from "../../stores/auth.js";
import api, { errMsg } from "../../services/api.js";

const router = useRouter();
const route = useRoute();
const auth = useAuthStore();

const slug = ref(localStorage.getItem("lastBusinessId") || "");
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
  if (!username.value || !password.value) {
    error.value = "Punan ang username at password.";
    return;
  }
  loading.value = true;
  try {
    await auth.login({ slug: slug.value, username: username.value, password: password.value });
    localStorage.setItem("lastBusinessId", slug.value.toLowerCase().trim());
    const target = typeof route.query.redirect === "string" ? route.query.redirect : null;
    router.replace(auth.isSuperAdmin ? "/superadmin" : target || "/dashboard");
  } catch (e) {
    error.value = errMsg(e, "Hindi maka-login.");
  } finally {
    loading.value = false;
  }
}

onMounted(() => { startIntro(); connect(); });
</script>

<template>
  <div class="login-bg">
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
          <img src="/images/logo-256.webp" alt="" class="login-logo" width="64" height="64" />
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
            <div class="input-group">
              <span class="input-group-text"><i class="bi bi-building"></i></span>
              <input id="bizid" v-model="slug" type="text" class="form-control"
                placeholder="hal. juan-lpg" autocapitalize="none" autocomplete="organization" />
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

          <button type="submit" class="btn btn-primary w-100 fw-semibold" :disabled="loading">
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
            <small class="text-muted">© 2026 Designed by: RDT Systems</small>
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
  background: #0b1f2a url("/images/bg-landscape-1280.webp") center / cover no-repeat;
}
@media (min-width: 1400px) { .login-bg { background-image: url("/images/bg-landscape-1920.webp"); } }
@media (orientation: portrait) { .login-bg { background-image: url("/images/bg-portrait-720.webp"); } }
@media (orientation: portrait) and (min-width: 600px) { .login-bg { background-image: url("/images/bg-portrait-1080.webp"); } }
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
  overflow: hidden;
}
.glass-head {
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
