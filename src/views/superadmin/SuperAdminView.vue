<script setup>
import { ref, reactive, computed, onMounted, watch } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import { formatPeso } from "../../composables/useMoney.js";
import { formatLongDatePH } from "../../utils/phTime.js";

// SuperAdmin console (✅ Phase 6a): tenants, impersonation, announcements, monitoring
const auth = useAuthStore();
const tab = ref("tenants");
const error = ref("");
const flash = ref("");
const notify = (m) => { flash.value = m; setTimeout(() => { if (flash.value === m) flash.value = ""; }, 5000); };
const fmt = (d) => (d ? new Date(d).toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" }) : "—");
const STATUS_CLS = { PENDING: "text-bg-warning", ACTIVE: "text-bg-success", TRIAL: "text-bg-info", SUSPENDED: "text-bg-danger" };

async function logout() {
  await auth.logout("LOGOUT");
  window.location.href = "/login";
}

// ===================== Tenants =====================
const tenants = ref({ rows: [], counts: {} });
const tFilter = reactive({ status: "", q: "" });
let qTimer = null;
async function loadTenants() {
  try { tenants.value = (await api.get("/superadmin/tenants", { params: { status: tFilter.status || undefined, q: tFilter.q || undefined } })).data; }
  catch (e) { error.value = errMsg(e); }
}
watch(() => tFilter.status, loadTenants);
watch(() => tFilter.q, () => { clearTimeout(qTimer); qTimer = setTimeout(loadTenants, 300); });

// Detalye / edit
const detail = ref(null);
const dErr = ref("");
const edit = reactive({});
const forcedMsg = ref("");
async function openTenant(t) {
  dErr.value = "";
  const { data } = await api.get(`/superadmin/tenants/${t._id}`);
  detail.value = data;
  const x = data.tenant;
  Object.assign(edit, {
    businessName: x.businessName, ownerName: x.ownerName, contactNumber: x.contactNumber, address: x.address, email: x.email, notes: x.notes, status: x.status,
    compliance: { ...x.compliance },
  });
  forcedMsg.value = x.forcedMessage || "";
}
async function saveTenant() {
  dErr.value = "";
  try {
    await api.patch(`/superadmin/tenants/${detail.value.tenant._id}`, { ...edit });
    notify(`Na-save ang ${edit.businessName}.`);
    detail.value = null;
    await loadTenants();
  } catch (e) { dErr.value = errMsg(e); }
}
async function approve(t, status) {
  try {
    await api.post(`/superadmin/tenants/${t._id}/approve`, { status });
    notify(`Na-approve ang ${t.businessName} (${status}).`);
    detail.value = null;
    await loadTenants();
  } catch (e) { error.value = errMsg(e); }
}
async function saveForced(clear = false) {
  dErr.value = "";
  try {
    await api.post(`/superadmin/tenants/${detail.value.tenant._id}/forced-notice`, { message: clear ? "" : forcedMsg.value });
    if (clear) forcedMsg.value = "";
    notify(clear ? "Tinanggal ang forced notice." : "Naipadala ang forced notice (lalabas sa loob ng 1 minuto).");
  } catch (e) { dErr.value = errMsg(e); }
}
async function viewAs(u) {
  dErr.value = "";
  try {
    const { data } = await api.post(`/superadmin/tenants/${detail.value.tenant._id}/impersonate`, { userId: u._id });
    auth.startImpersonation(data);
    window.location.href = "/dashboard";
  } catch (e) { dErr.value = errMsg(e); }
}

// Bagong tenant
const newOpen = ref(false);
const nErr = ref("");
const nf = reactive({});
function openNew() {
  Object.assign(nf, { businessName: "", slug: "", ownerName: "", contactNumber: "", address: "", email: "", username: "admin", password: "", status: "TRIAL" });
  nErr.value = "";
  newOpen.value = true;
}
async function createTenant() {
  nErr.value = "";
  try {
    await api.post("/superadmin/tenants", { ...nf });
    notify(`Nagawa ang ${nf.businessName} (${nf.slug}).`);
    newOpen.value = false;
    await loadTenants();
  } catch (e) { nErr.value = errMsg(e); }
}

// ===================== Announcements =====================
const anns = ref([]);
const aOpen = ref(false);
const aErr = ref("");
const af = reactive({});
const TYPES = ["INFO", "WARNING", "MAINTENANCE", "URGENT", "UPDATE"];
const toLocal = (d) => (d ? new Date(new Date(d).getTime() + 8 * 3600000).toISOString().slice(0, 16) : "");
async function loadAnns() { try { anns.value = (await api.get("/superadmin/announcements")).data; } catch (e) { error.value = errMsg(e); } }
function openAnn(a = null) {
  Object.assign(af, a
    ? { _id: a._id, type: a.type, title: a.title, body: a.body, tenant: a.tenant?._id || "", active: a.active, showOnLogin: a.showOnLogin, startsAt: toLocal(a.startsAt), endsAt: toLocal(a.endsAt) }
    : { _id: "", type: "INFO", title: "", body: "", tenant: "", active: true, showOnLogin: false, startsAt: "", endsAt: "" });
  aErr.value = "";
  aOpen.value = true;
}
async function saveAnn() {
  aErr.value = "";
  const body = { ...af, tenant: af.tenant || null, showOnLogin: af.tenant ? false : af.showOnLogin,
    startsAt: af.startsAt ? new Date(`${af.startsAt}:00+08:00`).toISOString() : null,
    endsAt: af.endsAt ? new Date(`${af.endsAt}:00+08:00`).toISOString() : null };
  delete body._id;
  try {
    if (af._id) await api.patch(`/superadmin/announcements/${af._id}`, body);
    else await api.post("/superadmin/announcements", body);
    aOpen.value = false;
    await loadAnns();
  } catch (e) { aErr.value = errMsg(e); }
}
async function delAnn(a) {
  if (!confirm(`Burahin ang "${a.title}"?`)) return;
  try { await api.delete(`/superadmin/announcements/${a._id}`); await loadAnns(); } catch (e) { error.value = errMsg(e); }
}

// ===================== Monitor =====================
const mon = ref(null);
async function loadMon() { try { mon.value = (await api.get("/superadmin/monitor")).data; } catch (e) { error.value = errMsg(e); } }
const EVT_CLS = { LOGIN: "text-bg-success", LOGOUT: "text-bg-secondary", AUTO_LOGOUT: "text-bg-light border", FAILED_LOGIN: "text-bg-danger", IMPERSONATE: "text-bg-warning", REGISTER: "text-bg-info" };

// ===== Usage (free tier limits) — kinukuha lang kapag binuksan/pinindot ang Refresh (walang polling)
const usage = ref(null);
const usageLoading = ref(false);
async function loadUsage() {
  usageLoading.value = true;
  try { usage.value = (await api.get("/superadmin/usage")).data; } catch (e) { error.value = errMsg(e); } finally { usageLoading.value = false; }
}
const pct = (used, limit) => (limit ? Math.min(100, Math.round((used / limit) * 1000) / 10) : null);
const barCls = (p) => (p === null ? "bg-secondary" : p >= 90 ? "bg-danger" : p >= 70 ? "bg-warning" : "bg-success");
const meters = computed(() => {
  const u = usage.value;
  if (!u) return [];
  const L = u.limits;
  return [
    { group: "MongoDB Atlas", label: "Storage (data + index)", used: u.mongo.usedMb, limit: L.dbMb, unit: "MB", note: `${u.mongo.objects.toLocaleString()} documents · ${u.mongo.storageMb} MB sa disk (naka-compress)` },
    { group: "MongoDB Atlas", label: "Connections ngayon", used: u.mongo.connections, limit: L.dbConnections, unit: "", note: u.mongo.connections === null ? "Hindi ibinibigay ng cluster — tingnan sa Atlas" : "" },
    { group: "Render", label: "Memory ng server (RAM)", used: u.render.rssMb, limit: L.ramMb, unit: "MB", note: `Gising nang ${u.render.uptimeHours} oras mula huling start · ${u.render.node}` },
    { group: "Render", label: "Instance hours ngayong buwan (tantiya)", used: u.render.awakeHoursMonth, limit: L.instanceHours, unit: "oras", note: "Binibilang ng app ang oras na gising ito. Ang opisyal na bilang ay nasa Render dashboard (kada workspace)." },
    { group: "Render", label: "Bandwidth palabas ng API ngayong buwan (tantiya)", used: u.traffic.month.gbOut, limit: L.bandwidthGb, unit: "GB", note: "5 GB kada buwan para sa BUONG Render workspace. Laki ng sagot ng API lang ang nabibilang dito (walang frontend sa Vercel) — ang opisyal ay nasa Render dashboard." },
  ].map((m) => ({ ...m, pct: m.used === null ? null : pct(m.used, m.limit) }));
});

watch(tab, (t) => { if (t === "announcements") loadAnns(); if (t === "monitor") loadMon(); if (t === "usage") loadUsage(); });
const pendingCount = computed(() => tenants.value.counts?.PENDING || 0);
onMounted(loadTenants);
</script>

<template>
  <div class="min-vh-100 bg-light">
    <nav class="navbar bg-dark px-3 py-2 shadow-sm">
      <span class="text-white fw-bold"><i class="bi bi-shield-lock me-2"></i>Super Admin · LPG</span>
      <div class="ms-auto d-flex align-items-center gap-2">
        <span class="badge bg-light text-dark">{{ auth.username }}</span>
        <button class="btn btn-sm btn-outline-light" @click="logout"><i class="bi bi-box-arrow-left me-1"></i>Logout</button>
      </div>
    </nav>

    <div class="container-fluid py-3" style="max-width: 1300px;">
      <div class="text-muted small mb-2"><i class="bi bi-calendar me-1"></i>{{ formatLongDatePH() }}</div>
      <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
      <div v-if="flash" class="alert alert-success py-2 small">{{ flash }}</div>

      <ul class="nav nav-tabs small mb-0">
        <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'tenants' }" @click="tab = 'tenants'">
          <i class="bi bi-buildings me-1"></i>Tenants <span v-if="pendingCount" class="badge text-bg-warning">{{ pendingCount }} pending</span></button></li>
        <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'announcements' }" @click="tab = 'announcements'"><i class="bi bi-megaphone me-1"></i>Announcements</button></li>
        <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'monitor' }" @click="tab = 'monitor'"><i class="bi bi-activity me-1"></i>Monitor</button></li>
        <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'usage' }" @click="tab = 'usage'"><i class="bi bi-speedometer me-1"></i>Usage</button></li>
      </ul>

      <!-- ===== Tenants ===== -->
      <div v-if="tab === 'tenants'" class="card border-0 shadow-sm rounded-top-0"><div class="card-body p-0">
        <div class="d-flex flex-wrap gap-2 p-2 border-bottom align-items-center">
          <div class="btn-group btn-group-sm flex-wrap">
            <button v-for="s in ['', 'PENDING', 'ACTIVE', 'TRIAL', 'SUSPENDED']" :key="s" class="btn btn-outline-secondary" :class="{ active: tFilter.status === s }" @click="tFilter.status = s">
              {{ s || "Lahat" }} <span v-if="s && tenants.counts[s]" class="badge text-bg-light">{{ tenants.counts[s] }}</span>
            </button>
          </div>
          <input v-model="tFilter.q" type="text" class="form-control form-control-sm" style="max-width: 240px;" placeholder="Hanapin…" aria-label="Hanapin ang tenant" />
          <button class="btn btn-primary btn-sm ms-auto" @click="openNew"><i class="bi bi-plus-lg me-1"></i>Bagong Tenant</button>
        </div>
        <div v-if="!tenants.rows.length" class="text-center text-muted small py-5">Walang tenant.</div>
        <div v-else class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light"><tr><th>Negosyo</th><th>Status</th><th>May-ari / Contact</th><th class="text-end">Users</th><th class="text-end">Benta 30d</th><th>Huling aktibidad</th><th>Ginawa</th><th></th></tr></thead>
            <tbody>
              <tr v-for="t in tenants.rows" :key="t._id">
                <td><div class="fw-semibold">{{ t.businessName }}</div><div class="text-muted" style="font-size: 0.7rem;">{{ t.slug }} · {{ t.source }}</div></td>
                <td><span class="badge" :class="STATUS_CLS[t.status]">{{ t.status }}</span> <i v-if="t.forcedMessage" class="bi bi-megaphone-fill text-warning" title="May forced notice"></i></td>
                <td>{{ t.ownerName || "—" }}<div class="text-muted" style="font-size: 0.7rem;">{{ t.contactNumber }} {{ t.email }}</div></td>
                <td class="text-end">{{ t.users }}</td>
                <td class="text-end">{{ t.sales30d }}<div class="text-muted" style="font-size: 0.7rem;">{{ formatPeso(t.revenue30d) }}</div></td>
                <td class="text-nowrap">{{ fmt(t.lastActivity) }}</td>
                <td class="text-nowrap">{{ fmt(t.createdAt) }}</td>
                <td class="text-end text-nowrap">
                  <template v-if="t.status === 'PENDING'">
                    <button class="btn btn-sm btn-success me-1" @click="approve(t, 'TRIAL')">Approve (Trial)</button>
                  </template>
                  <button class="btn btn-sm btn-outline-primary" @click="openTenant(t)">Buksan</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div></div>

      <!-- ===== Announcements ===== -->
      <div v-if="tab === 'announcements'" class="card border-0 shadow-sm rounded-top-0"><div class="card-body p-0">
        <div class="d-flex p-2 border-bottom"><button class="btn btn-primary btn-sm ms-auto" @click="openAnn()"><i class="bi bi-plus-lg me-1"></i>Bagong Announcement</button></div>
        <div v-if="!anns.length" class="text-center text-muted small py-5">Wala pa.</div>
        <div v-else class="table-responsive">
          <table class="table table-hover align-middle mb-0 small">
            <thead class="table-light"><tr><th>Uri</th><th>Title</th><th>Para kanino</th><th>Iskedyul</th><th>Status</th><th></th></tr></thead>
            <tbody>
              <tr v-for="a in anns" :key="a._id" :class="{ 'opacity-50': !a.active }">
                <td><span class="badge text-bg-light border">{{ a.type }}</span></td>
                <td><div class="fw-semibold">{{ a.title }}</div><div class="text-muted text-truncate" style="max-width: 320px; font-size: 0.7rem;">{{ a.body }}</div></td>
                <td>{{ a.tenant ? a.tenant.businessName : "Lahat" }} <span v-if="a.showOnLogin" class="badge text-bg-info">Login page</span></td>
                <td class="text-nowrap" style="font-size: 0.75rem;">{{ a.startsAt ? fmt(a.startsAt) : "Ngayon" }} → {{ a.endsAt ? fmt(a.endsAt) : "walang dulo" }}</td>
                <td><span class="badge" :class="a.active ? 'text-bg-success' : 'text-bg-secondary'">{{ a.active ? "Active" : "Off" }}</span></td>
                <td class="text-end text-nowrap">
                  <button class="btn btn-sm btn-outline-primary me-1" aria-label="Edit" @click="openAnn(a)"><i class="bi bi-pencil"></i></button>
                  <button class="btn btn-sm btn-outline-danger" aria-label="Burahin" @click="delAnn(a)"><i class="bi bi-trash"></i></button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div></div>

      <!-- ===== Monitor ===== -->
      <div v-if="tab === 'monitor'" class="card border-0 shadow-sm rounded-top-0"><div class="card-body">
        <div class="d-flex justify-content-end mb-2"><button class="btn btn-sm btn-outline-secondary" @click="loadMon"><i class="bi bi-arrow-clockwise me-1"></i>I-refresh</button></div>
        <div v-if="!mon" class="text-center text-muted py-4"><span class="spinner-border"></span></div>
        <template v-else>
          <h6 class="fw-bold small"><i class="bi bi-exclamation-triangle text-danger me-1"></i>Sunod-sunod na maling login (huling 1 oras, ≥3)</h6>
          <div v-if="!mon.failedBursts.length" class="small text-muted mb-3">Wala.</div>
          <table v-else class="table table-sm small mb-3">
            <thead class="table-light"><tr><th>Tenant</th><th>Username</th><th>IP</th><th class="text-end">Subok</th><th>Huli</th></tr></thead>
            <tbody><tr v-for="(f, i) in mon.failedBursts" :key="i" class="table-danger"><td>{{ f.tenant }}</td><td>{{ f.username }}</td><td>{{ f.ip }}</td><td class="text-end fw-bold">{{ f.attempts }}</td><td>{{ fmt(f.last) }}</td></tr></tbody>
          </table>

          <h6 class="fw-bold small"><i class="bi bi-people me-1"></i>Aktibong sessions ngayong araw</h6>
          <div v-if="!mon.activeSessions.length" class="small text-muted mb-3">Wala.</div>
          <table v-else class="table table-sm small mb-3">
            <thead class="table-light"><tr><th>Tenant</th><th>User</th><th class="text-end">Sessions</th><th class="text-end">Devices (IP)</th><th>Huling login</th></tr></thead>
            <tbody><tr v-for="(s, i) in mon.activeSessions" :key="i" :class="{ 'table-warning': s.multiDevice }">
              <td>{{ s.tenant }}</td><td>{{ s.username }}</td><td class="text-end">{{ s.sessions }}</td>
              <td class="text-end">{{ s.devices }} <i v-if="s.multiDevice" class="bi bi-phone-flip" title="Maraming device"></i></td><td>{{ fmt(s.last) }}</td>
            </tr></tbody>
          </table>

          <h6 class="fw-bold small"><i class="bi bi-list-ul me-1"></i>Mga huling pangyayari (24 oras)</h6>
          <div class="table-responsive">
            <table class="table table-sm small mb-0">
              <thead class="table-light"><tr><th>Kailan</th><th>Event</th><th>Tenant</th><th>User</th><th>IP</th></tr></thead>
              <tbody><tr v-for="(r, i) in mon.recent" :key="i">
                <td class="text-nowrap">{{ fmt(r.at) }}</td><td><span class="badge" :class="EVT_CLS[r.event]">{{ r.event }}</span></td>
                <td>{{ r.tenant }}</td><td>{{ r.username }}</td><td class="text-muted">{{ r.ip }}</td>
              </tr></tbody>
            </table>
          </div>
        </template>
      </div></div>
      <!-- ===== Usage ===== -->
      <div v-if="tab === 'usage'" class="card border-0 shadow-sm rounded-top-0"><div class="card-body">
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <small class="text-muted">Gamit kumpara sa limits ng free tier. Kinukuha lang kapag binuksan o ni-refresh (hindi nagdadagdag ng load).<template v-if="usage"> Huling kuha: {{ fmt(usage.at) }}</template></small>
          <button class="btn btn-sm btn-outline-secondary" :disabled="usageLoading" @click="loadUsage"><i class="bi bi-arrow-clockwise me-1"></i>I-refresh</button>
        </div>
        <div v-if="!usage" class="text-center text-muted py-4"><span class="spinner-border"></span></div>
        <template v-else>
          <div class="row g-3 mb-3">
            <div v-for="m in meters" :key="m.label" class="col-12 col-lg-6">
              <div class="border rounded-3 p-3 h-100">
                <div class="d-flex justify-content-between align-items-baseline gap-2">
                  <div><div class="text-muted" style="font-size: 0.7rem; letter-spacing: .05em;">{{ m.group.toUpperCase() }}</div><div class="fw-semibold small">{{ m.label }}</div></div>
                  <div class="text-end text-nowrap">
                    <span class="fw-bold">{{ m.used === null ? "—" : m.used.toLocaleString() }}</span>
                    <span class="text-muted small"> / {{ m.limit ? `${m.limit.toLocaleString()} ${m.unit}` : "?" }}</span>
                  </div>
                </div>
                <div class="progress mt-2" style="height: 8px;" role="progressbar" :aria-label="m.label" :aria-valuenow="m.pct ?? 0" aria-valuemin="0" aria-valuemax="100">
                  <div class="progress-bar" :class="barCls(m.pct)" :style="{ width: `${m.pct ?? 0}%` }"></div>
                </div>
                <div class="d-flex justify-content-between small mt-1">
                  <span class="text-muted">{{ m.note }}</span>
                  <span v-if="m.pct !== null" class="fw-semibold text-nowrap ms-2" :class="m.pct >= 90 ? 'text-danger' : m.pct >= 70 ? 'text-warning-emphasis' : 'text-success'">{{ m.pct }}%</span>
                </div>
              </div>
            </div>
          </div>

          <div class="row g-3">
            <div class="col-12 col-lg-6">
              <h6 class="fw-bold small">Trapiko ng API</h6>
              <table class="table table-sm small mb-2">
                <thead class="table-light"><tr><th></th><th class="text-end">Requests</th><th class="text-end">Palabas</th><th class="text-end">Error (5xx)</th></tr></thead>
                <tbody>
                  <tr><td>Ngayong araw</td><td class="text-end">{{ usage.traffic.today.requests.toLocaleString() }}</td><td class="text-end">{{ usage.traffic.today.mbOut }} MB</td><td class="text-end">{{ usage.traffic.today.errors5xx }}</td></tr>
                  <tr><td>Huling 7 araw</td><td class="text-end">{{ usage.traffic.last7.requests.toLocaleString() }}</td><td class="text-end">{{ usage.traffic.last7.mbOut }} MB</td><td class="text-end">{{ usage.traffic.last7.errors5xx }}</td></tr>
                  <tr><td>Ngayong buwan</td><td class="text-end">{{ usage.traffic.month.requests.toLocaleString() }}</td><td class="text-end">{{ usage.traffic.month.gbOut }} GB</td><td class="text-end">{{ usage.traffic.month.errors5xx }}</td></tr>
                </tbody>
              </table>
              <table v-if="usage.traffic.days.length" class="table table-sm small mb-2">
                <thead class="table-light"><tr><th>Araw</th><th class="text-end">Requests</th><th class="text-end">MB palabas</th><th class="text-end">Oras gising</th></tr></thead>
                <tbody><tr v-for="d in usage.traffic.days" :key="d.day"><td>{{ d.day }}</td><td class="text-end">{{ d.requests.toLocaleString() }}</td><td class="text-end">{{ d.mbOut }}</td><td class="text-end">{{ d.awakeHours }}</td></tr></tbody>
              </table>
              <p class="small text-muted mb-0">Ang data transfer ng Atlas (10 GB in / 10 GB out kada 7 araw) ay hindi nasusukat dito — tingnan sa Atlas → Metrics. Kadalasan ay mas maliit pa ito kaysa sa trapiko ng API.</p>
            </div>
            <div class="col-12 col-lg-6">
              <h6 class="fw-bold small">Pinakamalaking collections</h6>
              <table class="table table-sm small mb-3">
                <thead class="table-light"><tr><th>Collection</th><th class="text-end">Documents</th><th class="text-end">MB</th></tr></thead>
                <tbody><tr v-for="c in usage.mongo.collections.slice(0, 10)" :key="c.name"><td>{{ c.name }}</td><td class="text-end">{{ c.count.toLocaleString() }}</td><td class="text-end">{{ c.mb }}</td></tr></tbody>
              </table>
              <h6 class="fw-bold small">Kada tenant (pinakamarami muna)</h6>
              <table class="table table-sm small mb-0">
                <thead class="table-light"><tr><th>Negosyo</th><th>Status</th><th class="text-end">Benta</th><th class="text-end">Customers</th></tr></thead>
                <tbody><tr v-for="x in usage.perTenant" :key="x.slug"><td>{{ x.name }} <span class="text-muted">({{ x.slug }})</span></td><td><span class="badge" :class="STATUS_CLS[x.status]">{{ x.status }}</span></td><td class="text-end">{{ x.sales.toLocaleString() }}</td><td class="text-end">{{ x.customers.toLocaleString() }}</td></tr></tbody>
              </table>
            </div>
          </div>
        </template>
      </div></div>
    </div>

    <!-- Tenant detail -->
    <AppModal v-if="detail" :title="detail.tenant.businessName" icon="bi-building" size="modal-lg" @close="detail = null">
      <div v-if="dErr" class="alert alert-danger py-2 small">{{ dErr }}</div>
      <div v-if="detail.tenant.status === 'PENDING'" class="alert alert-warning py-2 small d-flex align-items-center gap-2">
        Naghihintay ng approval (nag-register {{ fmt(detail.tenant.createdAt) }}).
        <button class="btn btn-sm btn-success ms-auto" @click="approve(detail.tenant, 'TRIAL')">Approve bilang Trial</button>
        <button class="btn btn-sm btn-outline-success" @click="approve(detail.tenant, 'ACTIVE')">Approve bilang Active</button>
      </div>
      <div class="row g-2 small">
        <div class="col-md-6"><label class="form-label fw-semibold mb-0">Pangalan</label><input v-model="edit.businessName" class="form-control form-control-sm" /></div>
        <div class="col-md-3"><label class="form-label fw-semibold mb-0">Business ID</label><input :value="detail.tenant.slug" class="form-control form-control-sm" disabled /></div>
        <div class="col-md-3"><label class="form-label fw-semibold mb-0">Status</label>
          <select v-model="edit.status" class="form-select form-select-sm"><option v-for="s in ['PENDING', 'ACTIVE', 'TRIAL', 'SUSPENDED']" :key="s">{{ s }}</option></select></div>
        <div class="col-md-4"><label class="form-label fw-semibold mb-0">May-ari</label><input v-model="edit.ownerName" class="form-control form-control-sm" /></div>
        <div class="col-md-4"><label class="form-label fw-semibold mb-0">Contact</label><input v-model="edit.contactNumber" class="form-control form-control-sm" /></div>
        <div class="col-md-4"><label class="form-label fw-semibold mb-0">Email</label><input v-model="edit.email" class="form-control form-control-sm" /></div>
        <div class="col-12"><label class="form-label fw-semibold mb-0">Address</label><input v-model="edit.address" class="form-control form-control-sm" /></div>
        <div class="col-12"><small class="text-muted">Compliance (reference lang)</small></div>
        <div class="col-6 col-md-3"><label class="form-label mb-0">DOE SCC No.</label><input v-model="edit.compliance.doeSccNumber" class="form-control form-control-sm" /></div>
        <div class="col-6 col-md-3"><label class="form-label mb-0">Dealer permit</label><input v-model="edit.compliance.dealerPermit" class="form-control form-control-sm" /></div>
        <div class="col-6 col-md-3"><label class="form-label mb-0">BFP cert</label><input v-model="edit.compliance.bfpCert" class="form-control form-control-sm" /></div>
        <div class="col-6 col-md-3"><label class="form-label mb-0">DTI / Business permit</label><input v-model="edit.compliance.dtiPermit" class="form-control form-control-sm" /></div>
        <div class="col-12"><label class="form-label fw-semibold mb-0">Notes (ikaw lang ang nakakakita)</label><textarea v-model="edit.notes" rows="2" class="form-control form-control-sm"></textarea></div>
      </div>

      <hr>
      <h6 class="fw-bold small mb-1"><i class="bi bi-megaphone me-1"></i>Forced notice</h6>
      <p class="small text-muted mb-1">Full-screen na mensahe sa lahat ng user ng negosyong ito. Mala-logout sila kapag isinara.</p>
      <textarea v-model="forcedMsg" rows="2" maxlength="1000" class="form-control form-control-sm mb-1" placeholder="hal. May hindi pa bayad na subscription…"></textarea>
      <div class="d-flex gap-2 mb-2">
        <button class="btn btn-sm btn-warning" :disabled="!forcedMsg.trim()" @click="saveForced(false)">Ipadala</button>
        <button v-if="detail.tenant.forcedMessage || forcedMsg" class="btn btn-sm btn-outline-secondary" @click="saveForced(true)">Tanggalin</button>
      </div>

      <hr>
      <h6 class="fw-bold small mb-1"><i class="bi bi-people me-1"></i>Users</h6>
      <table class="table table-sm small mb-0">
        <tbody>
          <tr v-for="u in detail.users" :key="u._id" :class="{ 'opacity-50': !u.active }">
            <td>{{ u.username }} <span class="text-muted">{{ u.fullName }}</span></td>
            <td><span class="badge text-bg-light border">{{ u.role }}</span></td>
            <td class="text-end">
              <button v-if="u.active && ['ADMIN', 'STAFF'].includes(u.role) && ['ACTIVE', 'TRIAL'].includes(detail.tenant.status)" class="btn btn-sm btn-outline-warning" @click="viewAs(u)">
                <i class="bi bi-eye me-1"></i>View as {{ u.role }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <div class="form-text">Max 1 oras ang impersonation; may tatak na [SA] ang mga gagawin mo, at nakatala sa monitor.</div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="detail = null">Isara</button>
        <button class="btn btn-primary btn-sm fw-semibold" @click="saveTenant">Save</button>
      </template>
    </AppModal>

    <!-- Bagong tenant -->
    <AppModal v-if="newOpen" title="Bagong Tenant" icon="bi-plus-circle" @close="newOpen = false">
      <div v-if="nErr" class="alert alert-danger py-2 small">{{ nErr }}</div>
      <div class="row g-2 small">
        <div class="col-12"><label class="form-label fw-semibold mb-0">Pangalan ng negosyo *</label><input v-model="nf.businessName" class="form-control form-control-sm" /></div>
        <div class="col-7"><label class="form-label fw-semibold mb-0">Business ID *</label><input v-model="nf.slug" autocapitalize="none" class="form-control form-control-sm" placeholder="hal. juan-lpg" /></div>
        <div class="col-5"><label class="form-label fw-semibold mb-0">Status</label>
          <select v-model="nf.status" class="form-select form-select-sm"><option>TRIAL</option><option>ACTIVE</option></select></div>
        <div class="col-6"><label class="form-label mb-0">May-ari</label><input v-model="nf.ownerName" class="form-control form-control-sm" /></div>
        <div class="col-6"><label class="form-label mb-0">Contact</label><input v-model="nf.contactNumber" class="form-control form-control-sm" /></div>
        <div class="col-12"><label class="form-label mb-0">Address</label><input v-model="nf.address" class="form-control form-control-sm" /></div>
        <div class="col-6"><label class="form-label fw-semibold mb-0">Admin username *</label><input v-model="nf.username" autocapitalize="none" class="form-control form-control-sm" /></div>
        <div class="col-6"><label class="form-label fw-semibold mb-0">Admin password * (min. 8)</label><input v-model="nf.password" type="text" autocomplete="new-password" class="form-control form-control-sm" /></div>
      </div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="newOpen = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="!nf.businessName || !nf.slug || nf.password.length < 8" @click="createTenant">Gumawa</button>
      </template>
    </AppModal>

    <!-- Announcement -->
    <AppModal v-if="aOpen" :title="af._id ? 'Edit Announcement' : 'Bagong Announcement'" icon="bi-megaphone" @close="aOpen = false">
      <div v-if="aErr" class="alert alert-danger py-2 small">{{ aErr }}</div>
      <div class="row g-2 small">
        <div class="col-5"><label class="form-label fw-semibold mb-0">Uri</label><select v-model="af.type" class="form-select form-select-sm"><option v-for="x in TYPES" :key="x">{{ x }}</option></select></div>
        <div class="col-7"><label class="form-label fw-semibold mb-0">Para kanino</label>
          <select v-model="af.tenant" class="form-select form-select-sm"><option value="">Lahat ng negosyo</option>
            <option v-for="t in tenants.rows" :key="t._id" :value="t._id">{{ t.businessName }}</option></select></div>
        <div class="col-12"><label class="form-label fw-semibold mb-0">Title *</label><input v-model="af.title" maxlength="120" class="form-control form-control-sm" /></div>
        <div class="col-12"><label class="form-label fw-semibold mb-0">Mensahe</label><textarea v-model="af.body" rows="3" maxlength="2000" class="form-control form-control-sm"></textarea></div>
        <div class="col-6"><label class="form-label mb-0">Simula (PHT)</label><input v-model="af.startsAt" type="datetime-local" class="form-control form-control-sm" /></div>
        <div class="col-6"><label class="form-label mb-0">Hanggang (PHT)</label><input v-model="af.endsAt" type="datetime-local" class="form-control form-control-sm" /></div>
        <div class="col-6 form-check form-switch ms-2"><input id="aAct" v-model="af.active" class="form-check-input" type="checkbox" /><label class="form-check-label" for="aAct">Active</label></div>
        <div v-if="!af.tenant" class="col-5 form-check form-switch"><input id="aLogin" v-model="af.showOnLogin" class="form-check-input" type="checkbox" /><label class="form-check-label" for="aLogin">Ipakita sa login page</label></div>
      </div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="aOpen = false">Cancel</button>
        <button class="btn btn-primary btn-sm fw-semibold" :disabled="!af.title || af.title.length < 3" @click="saveAnn">Save</button>
      </template>
    </AppModal>
  </div>
</template>
