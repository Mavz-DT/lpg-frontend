<script setup>
import { ref, reactive, watch } from "vue";
import api, { errMsg } from "../../services/api.js";
import { BRAND } from "../../config/brand.js";

// Self-registration (✅ Phase 6a): PENDING hanggang i-approve ng SuperAdmin; walang auto-login.
const form = reactive({ businessName: "", slug: "", ownerName: "", contactNumber: "", address: "", email: "", username: "", password: "", confirm: "" });
const slugState = ref(null); // { available, reason }
const error = ref("");
const busy = ref(false);
const done = ref(null);
const showPw = ref(false);

// Mungkahing Business ID mula sa pangalan ng negosyo
let touchedSlug = false;
const toSlug = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
watch(() => form.businessName, (v) => { if (!touchedSlug) form.slug = toSlug(v); });
function onSlugInput() { touchedSlug = true; form.slug = toSlug(form.slug); }

let timer = null;
watch(() => form.slug, (v) => {
  clearTimeout(timer);
  slugState.value = null;
  if (v.length < 3) return;
  timer = setTimeout(async () => {
    try { slugState.value = (await api.get("/auth/slug-available", { params: { slug: v } })).data; } catch { /* ok */ }
  }, 400);
});

async function submit() {
  error.value = "";
  if (form.password !== form.confirm) { error.value = "Hindi magkapareho ang password."; return; }
  busy.value = true;
  try {
    const { confirm, ...body } = form;
    done.value = (await api.post("/auth/register", body)).data;
  } catch (e) {
    error.value = errMsg(e, "Hindi ma-register.");
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="login-bg">
    <div class="w-100" style="max-width: 520px;">
      <div class="glass-card">
        <div class="glass-head text-center py-3">
          <img :src="BRAND.logo" alt="" width="48" height="48" style="border-radius: 12px;" />
          <h5 class="fw-bold mb-0 mt-1">Mag-register ng Negosyo</h5>
          <small class="opacity-75">LPG Management System</small>
        </div>

        <div v-if="done" class="card-body p-4 text-center">
          <div class="mb-3" style="font-size: 2.5rem;">✅</div>
          <p class="fw-semibold">{{ done.message }}</p>
          <p class="small text-muted">Business ID: <strong>{{ done.slug }}</strong> — gamitin ito sa pag-login kapag na-approve na.</p>
          <router-link to="/login" class="btn btn-primary">Bumalik sa Login</router-link>
        </div>

        <form v-else class="card-body p-4" @submit.prevent="submit">
          <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
          <div class="row g-2">
            <div class="col-12">
              <label class="form-label small fw-semibold" for="rBiz">Pangalan ng negosyo *</label>
              <input id="rBiz" v-model="form.businessName" type="text" maxlength="120" class="form-control form-control-sm" placeholder="hal. Juan LPG Trading" required />
            </div>
            <div class="col-12">
              <label class="form-label small fw-semibold" for="rSlug">Business ID * <span class="text-muted fw-normal">(ita-type sa login)</span></label>
              <input id="rSlug" v-model="form.slug" type="text" maxlength="40" autocapitalize="none" class="form-control form-control-sm" required @input="onSlugInput" />
              <div v-if="slugState" class="form-text" :class="slugState.available ? 'text-success' : 'text-danger'">
                <i :class="slugState.available ? 'bi bi-check-circle' : 'bi bi-x-circle'"></i>
                {{ slugState.available ? "Available" : slugState.reason }}
              </div>
            </div>
            <div class="col-sm-6">
              <label class="form-label small fw-semibold" for="rOwner">May-ari</label>
              <input id="rOwner" v-model="form.ownerName" type="text" maxlength="120" class="form-control form-control-sm" />
            </div>
            <div class="col-sm-6">
              <label class="form-label small fw-semibold" for="rContact">Contact number</label>
              <input id="rContact" v-model="form.contactNumber" type="tel" maxlength="30" class="form-control form-control-sm" />
            </div>
            <div class="col-12">
              <label class="form-label small fw-semibold" for="rAddr">Address</label>
              <input id="rAddr" v-model="form.address" type="text" maxlength="200" class="form-control form-control-sm" />
            </div>
            <div class="col-12">
              <label class="form-label small fw-semibold" for="rEmail">Email</label>
              <input id="rEmail" v-model="form.email" type="email" maxlength="120" class="form-control form-control-sm" />
            </div>
            <div class="col-12"><hr class="my-1"><small class="text-muted">Admin account ng negosyo</small></div>
            <div class="col-12">
              <label class="form-label small fw-semibold" for="rUser">Username *</label>
              <input id="rUser" v-model="form.username" type="text" maxlength="40" autocapitalize="none" autocomplete="username" class="form-control form-control-sm" required />
            </div>
            <div class="col-sm-6">
              <label class="form-label small fw-semibold" for="rPw">Password * (min. 8)</label>
              <div class="input-group input-group-sm">
                <input id="rPw" v-model="form.password" :type="showPw ? 'text' : 'password'" autocomplete="new-password" class="form-control" required />
                <button class="btn btn-outline-secondary" type="button" :aria-label="showPw ? 'Itago' : 'Ipakita'" @click="showPw = !showPw"><i :class="showPw ? 'bi bi-eye-slash' : 'bi bi-eye'"></i></button>
              </div>
            </div>
            <div class="col-sm-6">
              <label class="form-label small fw-semibold" for="rPw2">Ulitin ang password *</label>
              <input id="rPw2" v-model="form.confirm" :type="showPw ? 'text' : 'password'" autocomplete="new-password" class="form-control form-control-sm" required />
            </div>
          </div>
          <button type="submit" class="btn btn-primary w-100 fw-semibold mt-3"
            :disabled="busy || form.password.length < 8 || (slugState && !slugState.available)">
            <span v-if="busy" class="spinner-border spinner-border-sm me-2"></span>Mag-register
          </button>
          <div class="text-center small mt-3">May account na? <router-link to="/login" class="fw-semibold">Mag-login</router-link></div>
        </form>
      </div>
    </div>
  </div>
</template>

<style scoped>
.login-bg {
  min-height: 100vh; min-height: 100dvh; display: flex; align-items: center; justify-content: center; padding: 1rem;
  position: relative;
  background: #0b1f2a url("/images/bg-landscape-1280.webp") center / cover no-repeat fixed;
}
/* Parehong background ng Login (optimized WebP) */
@media (min-width: 1400px) { .login-bg { background-image: url("/images/bg-landscape-1920.webp"); } }
@media (orientation: portrait) { .login-bg { background-image: url("/images/bg-portrait-720.webp"); background-attachment: scroll; } }
@media (orientation: portrait) and (min-width: 600px) { .login-bg { background-image: url("/images/bg-portrait-1080.webp"); } }
.login-bg::before { content: ""; position: fixed; inset: 0; background: rgba(5, 15, 25, 0.3); pointer-events: none; }
.login-bg > * { position: relative; }
.glass-card {
  background: rgba(255, 255, 255, 0.85); backdrop-filter: blur(20px) saturate(150%); -webkit-backdrop-filter: blur(20px) saturate(150%);
  border: 1px solid rgba(255, 255, 255, 0.6); border-radius: 1.25rem; box-shadow: 0 8px 32px rgba(0, 0, 0, 0.28); overflow: hidden;
}
.glass-head { background: rgba(13, 110, 253, 0.85); color: #fff; }
</style>
