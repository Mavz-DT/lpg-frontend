<script setup>
import { ref, reactive, onMounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import { ASSIGNABLE_MENUS } from "../../menus.js";

const auth = useAuthStore();
const users = ref([]);
const loading = ref(true);
const error = ref("");
const flash = ref("");
const ROLE_INFO = {
  ADMIN: { cls: "text-bg-primary", note: "Buong access (lahat ng menu)" },
  STAFF: { cls: "text-bg-secondary", note: "Mga naka-check na menu lang" },
  RIDER: { cls: "text-bg-info", note: "Para sa delivery (Phase 5)" },
};
const menuLabel = (k) => ASSIGNABLE_MENUS.find((m) => m.key === k)?.label.split(" (")[0] || k;
const notify = (m) => { flash.value = m; setTimeout(() => { if (flash.value === m) flash.value = ""; }, 4000); };

async function load() {
  loading.value = true;
  try { users.value = (await api.get("/users")).data.users; } catch (e) { error.value = errMsg(e); } finally { loading.value = false; }
}
const isMe = (u) => u.username === auth.username;

// ===== Add / Edit =====
const formOpen = ref(false);
const formErr = ref("");
const busy = ref(false);
const form = reactive({ _id: "", username: "", fullName: "", role: "STAFF", password: "", enabledMenus: ["pos"], active: true });
function openAdd() {
  Object.assign(form, { _id: "", username: "", fullName: "", role: "STAFF", password: "", enabledMenus: ["pos"], active: true });
  formErr.value = "";
  formOpen.value = true;
}
function openEdit(u) {
  Object.assign(form, { _id: u._id, username: u.username, fullName: u.fullName, role: u.role, password: "", enabledMenus: [...u.enabledMenus], active: u.active });
  formErr.value = "";
  formOpen.value = true;
}
async function save() {
  formErr.value = "";
  busy.value = true;
  try {
    if (form._id) {
      await api.patch(`/users/${form._id}`, { fullName: form.fullName, role: form.role, enabledMenus: form.enabledMenus, active: form.active });
      notify(`Na-update si ${form.username}.`);
    } else {
      await api.post("/users", { username: form.username, fullName: form.fullName, role: form.role, password: form.password, enabledMenus: form.enabledMenus });
      notify(`Nagawa ang account ni ${form.username}.`);
    }
    formOpen.value = false;
    await load();
  } catch (e) { formErr.value = errMsg(e); } finally { busy.value = false; }
}

// ===== Reset password =====
const resetUser = ref(null);
const resetPw = ref("");
const resetErr = ref("");
async function doReset() {
  resetErr.value = "";
  try {
    await api.post(`/users/${resetUser.value._id}/reset-password`, { password: resetPw.value });
    notify(`Na-reset ang password ni ${resetUser.value.username}. Na-logout siya sa lahat ng device.`);
    resetUser.value = null;
  } catch (e) { resetErr.value = errMsg(e); }
}

onMounted(load);
</script>

<template>
  <div>
    <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
      <div>
        <h5 class="fw-bold mb-0"><i class="bi bi-person-gear me-2 text-primary"></i>Manage Users</h5>
        <small class="text-muted">Mga account ng staff at ang menus na makikita nila</small>
      </div>
      <button class="btn btn-primary btn-sm fw-semibold" @click="openAdd"><i class="bi bi-person-plus me-1"></i>Bagong User</button>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
    <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>

    <div class="card border-0 shadow-sm">
      <div class="card-body p-0">
        <div v-if="loading" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
        <div v-else class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light"><tr><th>User</th><th>Role</th><th>Menus</th><th>Status</th><th></th></tr></thead>
            <tbody>
              <tr v-for="u in users" :key="u._id" :class="{ 'opacity-50': !u.active }">
                <td><div class="fw-semibold">{{ u.username }} <span v-if="isMe(u)" class="badge text-bg-light border">ikaw</span></div><div class="text-muted" style="font-size: 0.7rem;">{{ u.fullName }}</div></td>
                <td><span class="badge" :class="ROLE_INFO[u.role]?.cls">{{ u.role }}</span></td>
                <td>
                  <span v-if="u.role === 'ADMIN'" class="text-muted">Lahat</span>
                  <span v-else-if="!u.enabledMenus.length" class="text-muted">Dashboard lang</span>
                  <span v-for="m in u.enabledMenus" v-else :key="m" class="badge text-bg-light border me-1">{{ menuLabel(m) }}</span>
                </td>
                <td><span class="badge" :class="u.active ? 'text-bg-success' : 'text-bg-secondary'">{{ u.active ? "Active" : "Inactive" }}</span></td>
                <td class="text-end text-nowrap">
                  <button class="btn btn-sm btn-outline-secondary me-1" title="Reset password" @click="resetUser = u; resetPw = ''; resetErr = ''"><i class="bi bi-key"></i></button>
                  <button class="btn btn-sm btn-outline-primary" title="Edit" @click="openEdit(u)"><i class="bi bi-pencil"></i></button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <AppModal v-if="formOpen" :title="form._id ? `Edit ${form.username}` : 'Bagong User'" icon="bi-person-gear" @close="formOpen = false">
      <div v-if="formErr" class="alert alert-danger py-2 small">{{ formErr }}</div>
      <div class="row g-2">
        <div class="col-6">
          <label class="form-label small fw-semibold">Username *</label>
          <input v-model="form.username" type="text" maxlength="40" autocapitalize="none" class="form-control form-control-sm" :disabled="!!form._id" />
        </div>
        <div class="col-6">
          <label class="form-label small fw-semibold">Buong pangalan</label>
          <input v-model="form.fullName" type="text" maxlength="80" class="form-control form-control-sm" />
        </div>
        <div v-if="!form._id" class="col-12">
          <label class="form-label small fw-semibold">Password * <span class="text-muted fw-normal">(min. 8)</span></label>
          <input v-model="form.password" type="text" autocomplete="new-password" class="form-control form-control-sm" />
        </div>
        <div class="col-12">
          <label class="form-label small fw-semibold">Role</label>
          <div class="btn-group btn-group-sm w-100">
            <button v-for="r in ['STAFF', 'ADMIN', 'RIDER']" :key="r" type="button" class="btn"
              :class="form.role === r ? 'btn-primary' : 'btn-outline-primary'" :disabled="!!form._id && isMe(form)" @click="form.role = r">{{ r }}</button>
          </div>
          <div class="form-text">{{ ROLE_INFO[form.role].note }}</div>
        </div>
        <div v-if="form.role !== 'ADMIN'" class="col-12">
          <label class="form-label small fw-semibold">Menus na makikita</label>
          <div v-for="m in ASSIGNABLE_MENUS" :key="m.key" class="form-check">
            <input :id="`m-${m.key}`" v-model="form.enabledMenus" class="form-check-input" type="checkbox" :value="m.key" />
            <label class="form-check-label small" :for="`m-${m.key}`">{{ m.label }}</label>
          </div>
          <div class="form-text">Laging nakikita ang Dashboard.</div>
        </div>
        <div v-if="form._id" class="col-12">
          <div class="form-check form-switch">
            <input id="uActive" v-model="form.active" class="form-check-input" type="checkbox" :disabled="isMe(form)" />
            <label class="form-check-label small" for="uActive">Active <span class="text-muted">(kapag in-off, mala-logout agad)</span></label>
          </div>
        </div>
      </div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="formOpen = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="busy || !form.username || (!form._id && form.password.length < 8)" @click="save">
          <span v-if="busy" class="spinner-border spinner-border-sm me-1"></span>Save
        </button>
      </template>
    </AppModal>

    <AppModal v-if="resetUser" :title="`Reset password · ${resetUser.username}`" icon="bi-key" @close="resetUser = null">
      <div v-if="resetErr" class="alert alert-danger py-2 small">{{ resetErr }}</div>
      <label class="form-label small fw-semibold">Bagong password (min. 8)</label>
      <input v-model="resetPw" type="text" autocomplete="new-password" class="form-control form-control-sm" />
      <div class="form-text">Mala-logout agad si {{ resetUser.username }} sa lahat ng device.</div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="resetUser = null">Cancel</button>
        <button class="btn btn-warning btn-sm fw-semibold" :disabled="resetPw.length < 8" @click="doReset">Reset</button>
      </template>
    </AppModal>
  </div>
</template>
