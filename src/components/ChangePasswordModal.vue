<script setup>
import { ref } from "vue";
import api, { errMsg } from "../services/api.js";
import { useAuthStore } from "../stores/auth.js";
import AppModal from "./AppModal.vue";

const emit = defineEmits(["close"]);
const auth = useAuthStore();
const current = ref("");
const next = ref("");
const confirm = ref("");
const error = ref("");
const busy = ref(false);

async function save() {
  error.value = "";
  if (next.value !== confirm.value) { error.value = "Hindi magkapareho ang bagong password."; return; }
  busy.value = true;
  try {
    await api.post("/auth/change-password", { currentPassword: current.value, newPassword: next.value });
    // Na-revoke ang lahat ng session, kasama ito — mag-login ulit
    auth.clearSession();
    window.location.href = "/login?reason=password";
  } catch (e) {
    error.value = errMsg(e);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <AppModal title="Palitan ang Password" icon="bi-key" @close="emit('close')">
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <label class="form-label small fw-semibold">Kasalukuyang password</label>
    <input v-model="current" type="password" autocomplete="current-password" class="form-control form-control-sm mb-2" />
    <label class="form-label small fw-semibold">Bagong password (min. 8)</label>
    <input v-model="next" type="password" autocomplete="new-password" class="form-control form-control-sm mb-2" />
    <label class="form-label small fw-semibold">Ulitin ang bagong password</label>
    <input v-model="confirm" type="password" autocomplete="new-password" class="form-control form-control-sm" />
    <div class="form-text">Mala-logout ka sa lahat ng device pagkatapos.</div>
    <template #footer>
      <button class="btn btn-light btn-sm" @click="emit('close')">Cancel</button>
      <button class="btn btn-primary btn-sm fw-semibold" :disabled="busy || next.length < 8 || !current" @click="save">Save</button>
    </template>
  </AppModal>
</template>
