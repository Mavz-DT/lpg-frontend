<script setup>
import { ref, reactive, computed, onMounted, onUnmounted } from "vue";
import api, { errMsg } from "../../services/api.js";
import { useAuthStore } from "../../stores/auth.js";
import AppModal from "../../components/AppModal.vue";
import { formatPeso } from "../../composables/useMoney.js";
import { BRAND, HUB_LABELS, TENANT_HUB_LABELS } from "../../config/brand.js";

// ============================================================================
// SuperAdmin console — ayos at kilos ay gaya ng online WRS (Developer Dashboard):
// jump links, summary cards, All Accounts (icon actions + Apply Changes),
// Announcements, Billing & Payments, Activity Logs, Security. + LPG-only: Usage.
// ============================================================================
const auth = useAuthStore();
const error = ref("");
const success = ref("");
let flashTimer = null;
const notify = (m) => { success.value = m; error.value = ""; clearTimeout(flashTimer); flashTimer = setTimeout(() => { success.value = ""; }, 5000); };
const fail = (e) => { error.value = errMsg(e); success.value = ""; window.scrollTo({ top: 0, behavior: "smooth" }); };
const fmt = (d) => (d ? new Date(d).toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" }) : "—");
const todayPH = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);

const statusColors = { ACTIVE: "bg-success", TRIAL: "bg-info", SUSPENDED: "bg-danger", EXPIRED: "bg-secondary", PENDING: "bg-warning text-dark" };
const planColors = { TRIAL: "bg-warning text-dark", BASIC: "bg-primary", STANDARD: "bg-success" };
const paymentStatusColors = { PENDING: "bg-warning text-dark", VERIFIED: "bg-success", REJECTED: "bg-danger" };

async function logout() {
  await auth.logout("LOGOUT");
  window.location.href = "/login";
}
const jump = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

// ===================== Tenants =====================
const tenants = ref([]);
const loading = ref(true);
async function fetchTenants() {
  loading.value = true;
  try { tenants.value = (await api.get("/superadmin/tenants")).data.rows; } catch (e) { fail(e); } finally { loading.value = false; }
}
const countBy = (s) => tenants.value.filter((t) => t.status === s).length;

// Online (in-memory sa server; ang bukas na app ay nagpo-poll kada 60s)
const online = ref({});
async function fetchOnlineSessions() { try { online.value = (await api.get("/superadmin/online-sessions")).data; } catch { /* hayaan */ } }
const getOnlineUsers = (id) => online.value[id] || [];
const isOnline = (id) => getOnlineUsers(id).length > 0;
const totalOnlineTenants = computed(() => Object.keys(online.value).length);

// Filters (client-side, gaya ng WRS)
const filters = reactive({ search: "", hub: "", plan: "", status: "", online: "", lastLogin: "" });
const hasActiveFilters = computed(() => Object.values(filters).some(Boolean));
const clearFilters = () => Object.assign(filters, { search: "", hub: "", plan: "", status: "", online: "", lastLogin: "" });
const filteredTenants = computed(() => {
  const q = filters.search.trim().toLowerCase();
  return tenants.value.filter((t) => {
    if (q && !`${t.businessName} ${t.slug} ${t.ownerName || ""}`.toLowerCase().includes(q)) return false;
    if (filters.hub) {
      const h = t.hub || "rdt"; // "both" ay kasama sa filter ng bawat site
      if (filters.hub === "both" ? h !== "both" : h !== filters.hub && h !== "both") return false;
    }
    if (filters.plan && effective(t, "plan") !== filters.plan) return false;
    if (filters.status && effective(t, "status") !== filters.status) return false;
    if (filters.online === "online" && !isOnline(t._id)) return false;
    if (filters.online === "offline" && isOnline(t._id)) return false;
    if (filters.lastLogin === "logged" && !t.lastLoginAt) return false;
    if (filters.lastLogin === "never" && t.lastLoginAt) return false;
    return true;
  });
});

function formatLastLogin(d) { return d ? fmt(d) : "Never"; }
function lastLoginClass(d) {
  if (!d) return "text-danger fw-semibold";
  const days = (Date.now() - new Date(d).getTime()) / 86400000;
  if (days >= 10) return "text-danger fw-semibold";
  if (days >= 5) return "text-warning";
  return "text-muted";
}

// ===== Pending edits (Edit Account Status → Apply Changes / Discard) =====
const pending = ref({}); // tenantId → { status, plan, trialEndDate, subscriptionEndDate }
const applying = ref(false);
const pendingEditsCount = computed(() => Object.keys(pending.value).length);
const hasPending = (id) => !!pending.value[id];
const effective = (t, f) => (pending.value[t._id] && f in pending.value[t._id] ? pending.value[t._id][f] : t[f]);
const editModal = reactive({ show: false, tenant: null, status: "", plan: "", trialEndDate: "", subscriptionEndDate: "" });
function openEditModal(t) {
  Object.assign(editModal, {
    show: true, tenant: t,
    status: effective(t, "status"), plan: effective(t, "plan") || "TRIAL",
    trialEndDate: effective(t, "trialEndDate") || "", subscriptionEndDate: effective(t, "subscriptionEndDate") || "",
  });
}
function saveEditModal() {
  const t = editModal.tenant;
  const next = { status: editModal.status, plan: editModal.plan, trialEndDate: editModal.trialEndDate || null, subscriptionEndDate: editModal.subscriptionEndDate || null };
  const changed = Object.fromEntries(Object.entries(next).filter(([k, v]) => (t[k] ?? null) !== v));
  const copy = { ...pending.value };
  if (Object.keys(changed).length) copy[t._id] = changed; else delete copy[t._id];
  pending.value = copy;
  editModal.show = false;
}
async function applyChanges() {
  applying.value = true;
  let ok = 0;
  try {
    for (const [id, body] of Object.entries(pending.value)) {
      await api.patch(`/superadmin/tenants/${id}`, body);
      ok++;
      const copy = { ...pending.value }; delete copy[id]; pending.value = copy;
    }
    notify(`Na-apply ang pagbabago sa ${ok} account.`);
  } catch (e) { fail(e); } finally { applying.value = false; await fetchTenants(); }
}
const discardChanges = () => { pending.value = {}; };

// ===== Remarks (inline) =====
const editingRemarks = ref(null);
const remarksValue = ref("");
function startEditRemarks(t) { editingRemarks.value = t._id; remarksValue.value = t.notes || ""; }
async function saveRemarks(id) {
  try {
    await api.patch(`/superadmin/tenants/${id}`, { notes: remarksValue.value });
    const t = tenants.value.find((x) => x._id === id);
    if (t) t.notes = remarksValue.value.trim();
    editingRemarks.value = null;
  } catch (e) { fail(e); }
}

// ===== Row actions =====
async function updateStatus(t, status) {
  if (status === "SUSPENDED" && !confirm(`I-suspend ang ${t.businessName}? Hindi sila makakapag-login hangga't hindi na-activate.`)) return;
  try {
    if (t.status === "PENDING" && status === "ACTIVE") await api.post(`/superadmin/tenants/${t._id}/approve`, { status: "ACTIVE" });
    else await api.patch(`/superadmin/tenants/${t._id}`, { status });
    notify(`${t.businessName}: ${status}.`);
    await fetchTenants();
  } catch (e) { fail(e); }
}
async function toggleAutoReminder(t) {
  try {
    await api.patch(`/superadmin/tenants/${t._id}`, { autoReminderEnabled: !t.autoReminderEnabled });
    t.autoReminderEnabled = !t.autoReminderEnabled;
    notify(`Auto reminder ${t.autoReminderEnabled ? "ON" : "OFF"} — ${t.businessName}.`);
  } catch (e) { fail(e); }
}
const impersonating = ref(false);
async function impersonate(t, role) {
  const userId = role === "ADMIN" ? t.adminUserId : t.staffUserId;
  if (!userId) { error.value = `Walang active na ${role} ang ${t.businessName}.`; return; }
  impersonating.value = true;
  try {
    const { data } = await api.post(`/superadmin/tenants/${t._id}/impersonate`, { userId });
    auth.startImpersonation(data);
    window.location.href = "/dashboard";
  } catch (e) { fail(e); impersonating.value = false; }
}

// Reset admin password
const resetModal = reactive({ show: false, tenant: null, password: "", busy: false, err: "" });
const openResetPasswordModal = (t) => Object.assign(resetModal, { show: true, tenant: t, password: "", busy: false, err: "" });
async function doResetPassword() {
  resetModal.busy = true;
  resetModal.err = "";
  try {
    const { data } = await api.post(`/superadmin/tenants/${resetModal.tenant._id}/reset-admin-password`, { password: resetModal.password });
    resetModal.show = false;
    notify(`Na-reset ang password ni ${data.username} (${resetModal.tenant.businessName}). Na-logout siya sa lahat ng device.`);
  } catch (e) { resetModal.err = errMsg(e); } finally { resetModal.busy = false; }
}

// Forced message
const noticeModal = reactive({ show: false, tenant: null, message: "" });
const openNoticeModal = (t) => Object.assign(noticeModal, { show: true, tenant: t, message: t.forcedMessage || "" });
async function sendNotice(clear = false) {
  try {
    await api.post(`/superadmin/tenants/${noticeModal.tenant._id}/forced-notice`, { message: clear ? "" : noticeModal.message });
    noticeModal.show = false;
    notify(clear ? "Tinanggal ang forced message." : "Naipadala ang forced message (lalabas sa loob ng 1 minuto).");
    await fetchTenants();
  } catch (e) { fail(e); }
}

// View details (profile, compliance, users, login history)
const detail = ref(null);
const dErr = ref("");
const dEdit = reactive({});
const loginHist = ref([]);
async function viewDetails(t) {
  dErr.value = "";
  try {
    const [{ data }, hist] = await Promise.all([
      api.get(`/superadmin/tenants/${t._id}`),
      api.get(`/superadmin/tenants/${t._id}/login-history`, { params: { days: 90 } }),
    ]);
    detail.value = data;
    loginHist.value = hist.data;
    const x = data.tenant;
    Object.assign(dEdit, { businessName: x.businessName, ownerName: x.ownerName, contactNumber: x.contactNumber, address: x.address, email: x.email, messenger: x.messenger || "", hub: x.hub || "rdt", compliance: { ...x.compliance } });
  } catch (e) { fail(e); }
}
async function saveDetails() {
  dErr.value = "";
  try {
    await api.patch(`/superadmin/tenants/${detail.value.tenant._id}`, { ...dEdit });
    notify(`Na-save ang ${dEdit.businessName}.`);
    detail.value = null;
    await fetchTenants();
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
  Object.assign(nf, { businessName: "", slug: "", ownerName: "", contactNumber: "", address: "", email: "", username: "admin", password: "", status: "TRIAL", hub: BRAND.hub });
  nErr.value = "";
  newOpen.value = true;
}
async function createTenant() {
  nErr.value = "";
  try {
    await api.post("/superadmin/tenants", { ...nf });
    notify(`Nagawa ang ${nf.businessName} (${nf.slug}).`);
    newOpen.value = false;
    await fetchTenants();
  } catch (e) { nErr.value = errMsg(e); }
}

// ===================== Announcements =====================
const anns = ref([]);
const aOpen = ref(false);
const aErr = ref("");
const af = reactive({});
const TYPES = ["INFO", "WARNING", "MAINTENANCE", "URGENT", "UPDATE"];
const annTypeColors = { INFO: "bg-primary", WARNING: "bg-warning text-dark", MAINTENANCE: "bg-secondary", URGENT: "bg-danger", UPDATE: "bg-success" };
const toLocal = (d) => (d ? new Date(new Date(d).getTime() + 8 * 3600000).toISOString().slice(0, 16) : "");
async function loadAnns() { try { anns.value = (await api.get("/superadmin/announcements")).data; } catch (e) { fail(e); } }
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
async function toggleAnn(a) {
  try { await api.patch(`/superadmin/announcements/${a._id}`, { active: !a.active }); await loadAnns(); } catch (e) { fail(e); }
}
async function delAnn(a) {
  if (!confirm(`Burahin ang "${a.title}"?`)) return;
  try { await api.delete(`/superadmin/announcements/${a._id}`); await loadAnns(); } catch (e) { fail(e); }
}

// ===================== Billing & Payments =====================
const billingSettings = reactive({ gcashNumber: "", gcashName: "", qrImageUrl: "", gcashHubs: { fredren: { gcashNumber: "", gcashName: "", qrImageUrl: "" } }, defaultFees: { rdt: 0, fredren: 500 }, defaultBranchFees: { rdt: 150, fredren: null } });
// Ang GCash ng rdt ay nasa mismong billingSettings; ang ibang hub ay nasa gcashHubs
const SAMPLE_QR = { rdt: "/images/gcash-qr.png", fredren: "/images/lpgAlly_gcash-qr.png" };
const gcashRows = computed(() => Object.entries(HUB_LABELS).map(([hub, label]) => {
  const info = hub === "rdt" ? billingSettings : billingSettings.gcashHubs[hub];
  return { hub, label, info, sampleQr: SAMPLE_QR[hub], usesMain: hub !== "rdt" && !info.gcashNumber && !info.qrImageUrl };
}));
const billingSaving = ref(false);
const feeForm = reactive({ tenantId: "", monthlyFee: "", branchFee: "" });
const payments = ref([]);
const paymentsPending = ref(0);
const paymentFilter = ref("");
async function fetchBillingSettings() {
  try { Object.assign(billingSettings, (await api.get("/superadmin/billing-settings")).data); } catch (e) { fail(e); }
}
async function saveBillingSettings() {
  billingSaving.value = true;
  try { await api.put("/superadmin/billing-settings", { ...billingSettings }); notify("Na-save ang billing settings."); } catch (e) { fail(e); } finally { billingSaving.value = false; }
}
function pickFeeTenant() {
  const t = tenants.value.find((x) => x._id === feeForm.tenantId);
  feeForm.monthlyFee = t ? t.monthlyFee || "" : "";
  feeForm.branchFee = t && t.branchFee !== null && t.branchFee !== undefined ? t.branchFee : "";
}
async function saveMonthlyFee() {
  if (!feeForm.tenantId) return;
  try {
    await api.patch(`/superadmin/tenants/${feeForm.tenantId}`, { monthlyFee: feeForm.monthlyFee || 0, branchFee: feeForm.branchFee === "" ? null : feeForm.branchFee });
    notify("Na-save ang monthly fee.");
    await fetchTenants();
  } catch (e) { fail(e); }
}
async function fetchPayments() {
  try {
    const { data } = await api.get("/superadmin/payments", { params: { status: paymentFilter.value || undefined } });
    payments.value = data.rows;
    paymentsPending.value = data.pending;
  } catch (e) { fail(e); }
}
async function verifyPayment(p) {
  if (!confirm(`I-verify ang ₱${Number(p.amount).toLocaleString()} ng ${p.businessName} (Ref ${p.referenceNumber})?\n\nMadadagdagan ng 1 buwan ang subscription at magiging ACTIVE ang account.`)) return;
  try {
    const { data } = await api.post(`/superadmin/payments/${p.id}/verify`);
    notify(`Na-verify. ${p.businessName}: bayad hanggang ${data.extendedTo}.`);
    await Promise.all([fetchPayments(), fetchTenants()]);
  } catch (e) { fail(e); }
}
async function rejectPayment(p) {
  const reason = prompt(`Dahilan ng pag-reject sa Ref ${p.referenceNumber}? (makikita ng tenant)`, "Hindi makita ang bayad sa GCash");
  if (reason === null) return;
  try { await api.post(`/superadmin/payments/${p.id}/reject`, { reason }); notify("Na-reject ang bayad."); await fetchPayments(); } catch (e) { fail(e); }
}

// ===================== Activity Logs =====================
const activityLogs = ref([]);
const activityLoading = ref(false);
const activityTenantId = ref("");
const activityDate = ref(todayPH());
const LOG_CLS = { LOGIN: "bg-success", LOGOUT: "bg-secondary", AUTO_LOGOUT: "bg-light text-dark border", FAILED_LOGIN: "bg-danger", IMPERSONATE: "bg-warning text-dark", PASSWORD_RESET: "bg-info text-dark" };
async function fetchActivityLogs() {
  activityLoading.value = true;
  try {
    activityLogs.value = (await api.get("/superadmin/activity-logs", { params: { date: activityDate.value, tenant: activityTenantId.value || undefined } })).data.rows;
  } catch (e) { fail(e); } finally { activityLoading.value = false; }
}
const device = (ua) => {
  if (!ua) return "—";
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iOS" : /Windows/i.test(ua) ? "Windows" : /Mac OS/i.test(ua) ? "Mac" : /Linux/i.test(ua) ? "Linux" : "";
  const br = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "";
  return [br, os].filter(Boolean).join(" · ") || ua.slice(0, 40);
};
const duration = (m) => (m === null || m === undefined ? "—" : m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${m % 60}m`);

// ===================== Security (login monitor) =====================
const mon = ref(null);
async function loadMon() { try { mon.value = (await api.get("/superadmin/monitor")).data; } catch (e) { fail(e); } }

// ===================== Usage (LPG) — kinukuha lang kapag pinindot =====================
const usage = ref(null);
const usageLoading = ref(false);
async function loadUsage() {
  usageLoading.value = true;
  try { usage.value = (await api.get("/superadmin/usage")).data; } catch (e) { fail(e); } finally { usageLoading.value = false; }
}
const pct = (used, limit) => (limit ? Math.min(100, Math.round((used / limit) * 1000) / 10) : null);
const barCls = (p) => (p === null ? "bg-secondary" : p >= 90 ? "bg-danger" : p >= 70 ? "bg-warning" : "bg-success");
const meters = computed(() => {
  const u = usage.value;
  if (!u) return [];
  const L = u.limits;
  return [
    { group: "MongoDB Atlas", label: "Storage (data + index)", used: u.mongo.usedMb, limit: L.dbMb, unit: "MB", note: `${u.mongo.objects.toLocaleString()} documents · ${u.mongo.storageMb} MB sa disk` },
    { group: "MongoDB Atlas", label: "Connections ngayon", used: u.mongo.connections, limit: L.dbConnections, unit: "", note: u.mongo.connections === null ? "Hindi ibinibigay ng cluster — tingnan sa Atlas" : "" },
    { group: "Render", label: "Memory ng server (RAM)", used: u.render.rssMb, limit: L.ramMb, unit: "MB", note: `Gising nang ${u.render.uptimeHours} oras · ${u.render.node}` },
    { group: "Render", label: "Instance hours ngayong buwan (tantiya)", used: u.render.awakeHoursMonth, limit: L.instanceHours, unit: "oras", note: "Ang opisyal na bilang ay nasa Render dashboard." },
    { group: "Render", label: "Bandwidth palabas ng API ngayong buwan (tantiya)", used: u.traffic.month.gbOut, limit: L.bandwidthGb, unit: "GB", note: "5 GB kada buwan para sa buong Render workspace." },
  ].map((m) => ({ ...m, pct: m.used === null ? null : pct(m.used, m.limit) }));
});

// ===================== Push ("Enable Notif") =====================
const pushEnabled = ref(false);
const b64 = (s) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const raw = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(raw, (c) => c.charCodeAt(0)); };
// Pareho ba ang VAPID key ng subscription at ng server? (nagbago ang key → kailangang mag-subscribe ulit)
const sameKey = (sub, pub) => {
  try {
    const k = sub.options?.applicationServerKey;
    if (!k || !pub) return true;
    const a = new Uint8Array(k), b = b64(pub);
    return a.length === b.length && a.every((x, i) => x === b[i]);
  } catch { return true; }
};
// Kunin/gawin ang subscription at i-save sa server (laging ini-sync: baka nabura sa server o nagbago ang key)
async function syncPush({ ask = false } = {}) {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) throw new Error("Hindi suportado ng browser na ito ang notifications.");
  if (ask && Notification.permission !== "granted" && (await Notification.requestPermission()) !== "granted") throw new Error("Hindi pinayagan ang notifications. Buksan sa settings ng browser/site at i-Allow.");
  if (Notification.permission !== "granted") return false;
  const { data } = await api.get("/superadmin/push/public-key");
  if (!data.enabled) throw new Error("Hindi pa naka-setup ang notifications sa server (VAPID keys).");
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, data.publicKey)) { await sub.unsubscribe().catch(() => {}); sub = null; }
  if (!sub) {
    if (!ask) return false;
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(data.publicKey) });
  }
  const json = sub.toJSON();
  await api.post("/superadmin/push/subscribe", { endpoint: json.endpoint, keys: json.keys });
  return true;
}
async function checkPush() {
  try { pushEnabled.value = await syncPush(); } catch { pushEnabled.value = false; }
}
async function enablePushNotifications() {
  try {
    pushEnabled.value = await syncPush({ ask: true });
    if (pushEnabled.value) await testPush();
  } catch (e) { error.value = e.response ? errMsg(e) : e.message; }
}
// Subok: magpapadala ng notif sa lahat ng device ng SuperAdmin
const pushTesting = ref(false);
async function testPush() {
  pushTesting.value = true;
  try {
    await syncPush();
    const { data } = await api.post("/superadmin/push/test");
    if (data.sent) notify(`Naka-ON ang notifications (login, registration, bayad, branch). Naipadala ang subok sa ${data.sent} sa ${data.devices} device.`);
    else error.value = `Walang naipadalang subok (${data.devices} device na naka-save). Pindutin ulit ang Enable Notif sa device na ito.`;
  } catch (e) { error.value = e.response ? errMsg(e) : e.message; } finally { pushTesting.value = false; }
}

// ===================== Multi-branch: mga hiling na branch =====================
const branchReqs = ref([]);
const branchPending = ref(0);
const branchFilter = ref("PENDING");
const branchTrialDefault = ref(30);
const trialDays = reactive({});
async function fetchBranchRequests() {
  try {
    const { data } = await api.get("/superadmin/branch-requests", { params: { status: branchFilter.value || undefined } });
    branchReqs.value = data.rows;
    branchPending.value = data.pending;
    branchTrialDefault.value = data.defaultTrialDays;
    for (const r of data.rows) if (trialDays[r._id] === undefined) trialDays[r._id] = data.defaultTrialDays;
  } catch (e) { fail(e); }
}
async function approveBranch(r) {
  const days = Number(trialDays[r._id] ?? branchTrialDefault.value);
  if (!confirm(`I-approve ang branch na "${r.businessName}" (${r.slug}) ng ${r.mainName}?\n\nTrial: ${days} araw. Pagkatapos, may branch fee na idadagdag sa bayarin ng main.`)) return;
  try {
    await api.post(`/superadmin/branch-requests/${r._id}/approve`, { trialDays: days });
    notify(`Naaprubahan ang ${r.businessName}.`);
    await Promise.all([fetchBranchRequests(), fetchTenants()]);
  } catch (e) { fail(e); }
}
async function rejectBranch(r) {
  const reason = prompt(`Dahilan ng hindi pag-apruba sa "${r.businessName}"? (makikita ng tenant)`, "");
  if (!reason) return;
  try { await api.post(`/superadmin/branch-requests/${r._id}/reject`, { reason }); notify("Na-reject ang hiling."); await fetchBranchRequests(); } catch (e) { fail(e); }
}

// ===================== Init =====================
let onlineTimer = null;
onMounted(async () => {
  await fetchTenants();
  fetchOnlineSessions();
  loadAnns();
  fetchBillingSettings();
  fetchPayments();
  fetchBranchRequests();
  fetchActivityLogs();
  loadMon();
  checkPush();
  onlineTimer = setInterval(fetchOnlineSessions, 60000);
  if (location.hash) setTimeout(() => jump(location.hash.slice(1)), 300);
});
onUnmounted(() => clearInterval(onlineTimer));
</script>

<template>
  <div class="min-vh-100 bg-light">
    <!-- Top Navbar -->
    <nav class="navbar bg-dark px-3 px-md-4 py-2 sticky-top shadow-sm">
      <div class="container-fluid p-0 d-flex align-items-center justify-content-between gap-2">
        <div class="d-flex align-items-center gap-2 flex-shrink-0">
          <i class="bi bi-shield-fill-check text-warning fs-5"></i>
          <div>
            <div class="text-white fw-bold lh-1" style="font-size: 0.9rem;">Developer Dashboard</div>
            <div class="text-warning lh-1" style="font-size: 0.7rem;">Super Admin Panel · LPG</div>
          </div>
        </div>

        <div class="d-none d-md-flex align-items-center gap-2 mx-auto custom-nav-links">
          <a href="#all-accounts-section" class="nav-link-jump" @click.prevent="jump('all-accounts-section')"><i class="bi bi-list-ul me-1"></i>Accounts</a>
          <span class="nav-divider">|</span>
          <a href="#announcements-section" class="nav-link-jump" @click.prevent="jump('announcements-section')"><i class="bi bi-megaphone me-1"></i>Announcements</a>
          <span class="nav-divider">|</span>
          <a href="#billing-section" class="nav-link-jump" @click.prevent="jump('billing-section')"><i class="bi bi-cash-coin me-1"></i>Billing</a>
          <span class="nav-divider">|</span>
          <a href="#branches-section" class="nav-link-jump" @click.prevent="jump('branches-section')"><i class="bi bi-diagram-3 me-1"></i>Branches<span v-if="branchPending" class="badge bg-warning text-dark ms-1">{{ branchPending }}</span></a>
          <span class="nav-divider">|</span>
          <a href="#activity-logs-section" class="nav-link-jump" @click.prevent="jump('activity-logs-section')"><i class="bi bi-journal-text me-1"></i>Logs</a>
          <span class="nav-divider">|</span>
          <a href="#security-section" class="nav-link-jump" @click.prevent="jump('security-section')"><i class="bi bi-shield-lock me-1"></i>Security</a>
          <span class="nav-divider">|</span>
          <a href="#usage-section" class="nav-link-jump" @click.prevent="jump('usage-section')"><i class="bi bi-speedometer me-1"></i>Usage</a>
        </div>

        <div class="d-flex align-items-center gap-2 gap-md-3 flex-shrink-0">
          <span class="badge bg-warning text-dark px-2 py-1" style="font-size: 0.75rem;"><i class="bi bi-person-fill-gear me-1"></i>{{ auth.username }}</span>
          <button class="btn btn-sm py-1 px-2" style="font-size: 0.75rem;" :class="pushEnabled ? 'btn-success' : 'btn-outline-warning'"
            :disabled="pushTesting" :title="pushEnabled ? 'Push notifications ON — pindutin para magpadala ng subok' : 'Enable push notifications'" @click="pushEnabled ? testPush() : enablePushNotifications()">
            <i class="bi" :class="pushEnabled ? 'bi-bell-fill' : 'bi-bell'"></i> {{ pushEnabled ? "Notif ON · Subok" : "Enable Notif" }}
          </button>
          <button class="btn btn-sm btn-outline-light py-1 px-2" style="font-size: 0.75rem;" @click="logout"><i class="bi bi-box-arrow-left me-1"></i>Logout</button>
        </div>
      </div>
    </nav>

    <div class="p-3 p-md-4">
      <!-- Header -->
      <div class="d-flex align-items-center justify-content-between mb-4 flex-wrap gap-2">
        <div>
          <h4 class="fw-bold mb-0"><i class="bi bi-building me-2 text-primary"></i>Tenant Management</h4>
          <small class="text-muted">Manage all LPG dealer accounts</small>
        </div>
        <div class="d-flex align-items-center gap-2">
          <button class="btn btn-outline-danger btn-sm" @click="jump('security-section')"><i class="bi bi-shield-lock me-1"></i>Security Monitor</button>
          <button class="btn btn-success btn-sm" @click="openNew"><i class="bi bi-plus-lg me-1"></i>Bagong Tenant</button>
          <button class="btn btn-primary btn-sm" :disabled="loading" @click="fetchTenants(); fetchOnlineSessions()"><i class="bi bi-arrow-clockwise me-1"></i>Refresh</button>
        </div>
      </div>

      <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>
      <div v-if="success" class="alert alert-success py-2 small">{{ success }}</div>

      <!-- Summary Cards -->
      <div class="row g-3 mb-3">
        <div class="col-6 col-md-4 col-xl-2"><div class="card border-0 shadow-sm rounded-4 text-center p-3"><div class="text-muted small">Total Accounts</div><div class="fw-bold fs-4 text-primary">{{ tenants.length }}</div></div></div>
        <div class="col-6 col-md-4 col-xl-2"><div class="card border-0 shadow-sm rounded-4 text-center p-3"><div class="text-muted small">Active</div><div class="fw-bold fs-4 text-success">{{ countBy("ACTIVE") }}</div></div></div>
        <div class="col-6 col-md-4 col-xl-2"><div class="card border-0 shadow-sm rounded-4 text-center p-3"><div class="text-muted small">Trial</div><div class="fw-bold fs-4 text-info">{{ countBy("TRIAL") }}</div></div></div>
        <div class="col-6 col-md-4 col-xl-2"><div class="card border-0 shadow-sm rounded-4 text-center p-3"><div class="text-muted small">Suspended</div><div class="fw-bold fs-4 text-danger">{{ countBy("SUSPENDED") }}</div></div></div>
        <div class="col-6 col-md-4 col-xl-2"><div class="card border-0 shadow-sm rounded-4 text-center p-3"><div class="text-muted small">Expired</div><div class="fw-bold fs-4 text-secondary">{{ countBy("EXPIRED") }}</div></div></div>
        <div class="col-6 col-md-4 col-xl-2"><div class="card border-0 shadow-sm rounded-4 text-center p-3 border-start border-warning border-4"><div class="text-muted small"><i class="bi bi-hourglass-split text-warning me-1"></i>Pending Approval</div><div class="fw-bold fs-4 text-warning">{{ countBy("PENDING") }}</div></div></div>
      </div>
      <div class="card border-0 shadow-sm rounded-4 mb-3">
        <div class="card-body py-2 px-3 d-flex align-items-center gap-2">
          <span class="badge bg-success fs-6">🟢 {{ totalOnlineTenants }}</span>
          <span class="small text-muted">tenant{{ totalOnlineTenants !== 1 ? "s" : "" }} online ngayon</span>
          <span v-if="paymentsPending" class="badge bg-warning text-dark ms-2" role="button" @click="jump('billing-section')"><i class="bi bi-cash-coin me-1"></i>{{ paymentsPending }} bayad na naghihintay</span>
          <button class="btn btn-sm btn-outline-secondary ms-auto" title="I-refresh ang online" aria-label="I-refresh ang online" @click="fetchOnlineSessions"><i class="bi bi-arrow-clockwise"></i></button>
        </div>
      </div>

      <!-- Tenants Table -->
      <div id="all-accounts-section" class="card shadow-sm border-0 rounded-4">
        <div class="card-header bg-dark text-white rounded-top-4 py-2 px-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <div class="d-flex align-items-center gap-2">
            <i class="bi bi-list-ul me-1"></i>All Accounts
            <span v-if="!loading && tenants.length" class="badge bg-secondary">{{ filteredTenants.length }} of {{ tenants.length }}</span>
          </div>
          <div v-if="!loading && tenants.length" class="d-flex align-items-center gap-2 flex-wrap">
            <div class="input-group input-group-sm" style="width: 170px;">
              <span class="input-group-text bg-secondary text-white border-0 py-0 px-2" style="font-size: 0.75rem;"><i class="bi bi-search"></i></span>
              <input v-model="filters.search" type="text" class="form-control form-control-sm bg-light border-0" placeholder="Search name/slug..." aria-label="Hanapin ang tenant" />
            </div>
            <select v-model="filters.hub" class="form-select form-select-sm bg-light border-0" style="width: 150px;" aria-label="Hub">
              <option value="">All Hubs</option><option v-for="(lbl, h) in TENANT_HUB_LABELS" :key="h" :value="h">{{ h === "both" ? "Pareho lang" : lbl }}</option>
            </select>
            <select v-model="filters.plan" class="form-select form-select-sm bg-light border-0" style="width: 105px;" aria-label="Plan">
              <option value="">All Plans</option><option value="BASIC">BASIC</option><option value="STANDARD">STANDARD</option><option value="TRIAL">TRIAL</option>
            </select>
            <select v-model="filters.status" class="form-select form-select-sm bg-light border-0" style="width: 115px;" aria-label="Status">
              <option value="">All Status</option><option value="PENDING">PENDING</option><option value="ACTIVE">ACTIVE</option><option value="TRIAL">TRIAL</option><option value="SUSPENDED">SUSPENDED</option><option value="EXPIRED">EXPIRED</option>
            </select>
            <select v-model="filters.online" class="form-select form-select-sm bg-light border-0" style="width: 110px;" aria-label="Online">
              <option value="">All</option><option value="online">🟢 Online</option><option value="offline">⚫ Offline</option>
            </select>
            <select v-model="filters.lastLogin" class="form-select form-select-sm bg-light border-0" style="width: 135px;" aria-label="Last login">
              <option value="">All Logins</option><option value="logged">Has Last Login</option><option value="never">Never Logged In</option>
            </select>
            <button v-if="hasActiveFilters" class="btn btn-sm btn-outline-warning py-0 px-2" style="font-size: 0.7rem;" @click="clearFilters"><i class="bi bi-x-circle me-1"></i>Clear</button>
          </div>
        </div>

        <div v-if="pendingEditsCount > 0" class="d-flex align-items-center justify-content-between gap-2 px-3 py-2 bg-warning bg-opacity-10 border-bottom flex-wrap">
          <span class="small fw-semibold text-dark"><i class="bi bi-pencil-square me-1"></i>{{ pendingEditsCount }} account{{ pendingEditsCount !== 1 ? "s" : "" }} na may hindi pa na-a-apply na pagbabago</span>
          <div class="d-flex gap-2">
            <button class="btn btn-sm btn-success" :disabled="applying" @click="applyChanges">
              <span v-if="applying"><span class="spinner-border spinner-border-sm me-1"></span>Applying...</span>
              <span v-else><i class="bi bi-check2-all me-1"></i>Apply Changes</span>
            </button>
            <button class="btn btn-sm btn-outline-secondary" :disabled="applying" @click="discardChanges"><i class="bi bi-x-circle me-1"></i>Discard</button>
          </div>
        </div>

        <div class="card-body p-0">
          <div v-if="loading" class="text-center py-4"><span class="spinner-border text-primary"></span></div>
          <div v-else-if="!tenants.length" class="text-center text-muted py-4 small">Walang registered accounts pa.</div>
          <div v-else-if="!filteredTenants.length" class="text-center text-muted py-4 small"><i class="bi bi-filter-circle d-block fs-4 mb-1 text-secondary"></i>Walang account na tumugma sa filter criteria.</div>
          <div v-else class="accounts-scroll">
            <table class="table table-hover table-sm mb-0 small" style="table-layout: fixed; min-width: 1620px;">
              <thead class="table-light">
                <tr>
                  <th class="ps-3" style="width: 180px;">Business Name</th>
                  <th style="width: 110px;">Slug</th>
                  <th style="width: 170px;">Messenger / Contact</th>
                  <th class="text-center" style="width: 60px;">Users</th>
                  <th class="text-center" style="width: 90px;">Plan</th>
                  <th class="text-center" style="width: 100px;">Status</th>
                  <th style="width: 100px;">Trial End</th>
                  <th style="width: 100px;">Sub End</th>
                  <th class="text-end" style="width: 90px;">Fee/buwan</th>
                  <th style="width: 140px;">Last Login</th>
                  <th class="text-center" style="width: 120px;">Online</th>
                  <th style="width: 170px;">Remarks</th>
                  <th class="text-center" style="width: 300px;">Actions</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="t in filteredTenants" :key="t._id" class="align-middle">
                  <td class="ps-3 fw-semibold text-truncate" :title="t.businessName">
                    {{ t.businessName }}
                    <span v-if="hasPending(t._id)" class="badge bg-warning text-dark ms-1" style="font-size: 0.55rem;" title="May hindi pa na-a-apply na pagbabago">●</span>
                    <div class="text-muted fw-normal text-truncate" style="font-size: 0.68rem;">{{ t.ownerName || "" }}</div>
                    <div v-if="t.parentName" class="fw-normal" style="font-size: 0.65rem;"><span class="badge bg-primary-subtle text-primary-emphasis">Branch ng {{ t.parentName }}</span></div>
                    <div v-else-if="t.branchCount" class="fw-normal" style="font-size: 0.65rem;"><span class="badge bg-primary">{{ t.branchCount }} branch</span></div>
                  </td>
                  <td class="text-muted text-truncate" :title="t.slug">{{ t.slug }}
                    <div><span class="badge" :class="{ rdt: 'bg-light text-secondary border', fredren: 'bg-info text-dark', both: 'bg-success' }[t.hub || 'rdt']" style="font-size: 0.6rem;">{{ TENANT_HUB_LABELS[t.hub || "rdt"] }}</span></div>
                  </td>
                  <td class="text-muted text-truncate" :title="`${t.messenger ? 'Messenger: ' + t.messenger : ''} ${t.email || ''} ${t.contactNumber || ''}`"><template v-if="t.messenger"><i class="bi bi-messenger me-1"></i>{{ t.messenger }}</template><template v-else>{{ t.email || "—" }}</template><div style="font-size: 0.68rem;">{{ t.contactNumber }}</div></td>
                  <td class="text-center"><span class="badge bg-secondary">{{ t.users }}</span></td>
                  <td class="text-center"><span :class="['badge', planColors[effective(t, 'plan')] || 'bg-secondary']">{{ effective(t, "plan") }}</span></td>
                  <td class="text-center">
                    <span :class="['badge', statusColors[effective(t, 'status')] || 'bg-secondary']">{{ effective(t, "status") }}</span>
                    <i v-if="t.forcedMessage" class="bi bi-megaphone-fill text-danger ms-1" title="May aktibong forced message"></i>
                  </td>
                  <td class="text-muted">{{ effective(t, "trialEndDate") || "—" }}</td>
                  <td class="text-muted">{{ effective(t, "subscriptionEndDate") || "—" }}</td>
                  <td class="text-end text-muted">{{ t.monthlyFee ? formatPeso(t.monthlyFee) : "—" }}</td>
                  <td class="small" :class="lastLoginClass(t.lastLoginAt)">{{ formatLastLogin(t.lastLoginAt) }}</td>
                  <td class="text-center">
                    <div v-if="isOnline(t._id)">
                      <div v-for="u in getOnlineUsers(t._id)" :key="u.username" class="d-flex align-items-center justify-content-center gap-1 mb-1 text-truncate">
                        <span class="rounded-circle bg-success d-inline-block flex-shrink-0" style="width: 8px; height: 8px;"></span>
                        <span class="small text-truncate" :class="u.role === 'ADMIN' ? 'text-primary' : 'text-secondary'" style="font-size: 0.7rem;" :title="u.username">
                          {{ u.username }} <span class="badge ms-1" :class="u.role === 'ADMIN' ? 'bg-primary' : 'bg-secondary'" style="font-size: 0.55rem;">{{ u.role }}</span>
                        </span>
                      </div>
                    </div>
                    <span v-else class="text-muted small"><span class="rounded-circle bg-secondary d-inline-block me-1" style="width: 8px; height: 8px;"></span>Offline</span>
                  </td>
                  <td>
                    <div v-if="editingRemarks !== t._id" class="d-flex align-items-center justify-content-between gap-1">
                      <span v-if="t.notes" class="small text-muted text-truncate" style="font-size: 0.75rem; max-width: 130px;" :title="t.notes">{{ t.notes }}</span>
                      <span v-else class="text-muted small fst-italic" style="font-size: 0.7rem;">No remarks</span>
                      <button class="btn btn-sm btn-outline-secondary py-0 flex-shrink-0" style="font-size: 0.6rem;" title="Edit remarks" aria-label="Edit remarks" @click="startEditRemarks(t)"><i class="bi bi-pencil"></i></button>
                    </div>
                    <div v-else class="d-flex gap-1 align-items-center">
                      <input v-model="remarksValue" type="text" maxlength="1000" class="form-control form-control-sm" style="font-size: 0.75rem;" placeholder="Add notes..." aria-label="Remarks"
                        @keyup.enter="saveRemarks(t._id)" @keyup.escape="editingRemarks = null" />
                      <button class="btn btn-sm btn-success p-1 flex-shrink-0" aria-label="I-save" @click="saveRemarks(t._id)"><i class="bi bi-check-lg" style="font-size: 0.7rem;"></i></button>
                      <button class="btn btn-sm btn-secondary p-1 flex-shrink-0" aria-label="Kanselahin" @click="editingRemarks = null"><i class="bi bi-x-lg" style="font-size: 0.7rem;"></i></button>
                    </div>
                  </td>
                  <td class="text-center">
                    <div class="d-flex gap-1 justify-content-center align-items-center flex-wrap">
                      <button class="btn btn-sm btn-outline-primary" title="View Details" aria-label="View Details" @click="viewDetails(t)"><i class="bi bi-eye"></i></button>
                      <button class="btn btn-sm btn-outline-warning" title="Edit Status" aria-label="Edit Status" @click="openEditModal(t)"><i class="bi bi-pencil"></i></button>
                      <button class="btn btn-sm btn-outline-warning" title="Reset Admin Password" aria-label="Reset Admin Password" @click="openResetPasswordModal(t)"><i class="bi bi-key"></i></button>
                      <button :class="['btn btn-sm', t.forcedMessage ? 'btn-danger' : 'btn-outline-secondary']" :title="t.forcedMessage ? 'May aktibong forced message' : 'Forced message'" aria-label="Forced message" @click="openNoticeModal(t)"><i class="bi bi-megaphone"></i></button>
                      <button :class="['btn btn-sm', t.autoReminderEnabled ? 'btn-warning' : 'btn-outline-secondary']" :title="t.autoReminderEnabled ? 'Auto reminder: ON — i-click para i-off' : 'Auto reminder: OFF — i-click para i-on'" aria-label="Auto reminder" @click="toggleAutoReminder(t)"><i class="bi bi-alarm"></i></button>
                      <button class="btn btn-sm btn-outline-success" :disabled="impersonating || !t.adminUserId" title="Access as Admin" aria-label="Access as Admin" @click="impersonate(t, 'ADMIN')"><i class="bi bi-person-badge"></i></button>
                      <button class="btn btn-sm btn-outline-info" :disabled="impersonating || !t.staffUserId" title="Access as Staff" aria-label="Access as Staff" @click="impersonate(t, 'STAFF')"><i class="bi bi-person"></i></button>
                      <button v-if="t.status === 'PENDING'" class="btn btn-sm btn-success" title="Approve Registration" aria-label="Approve Registration" @click="updateStatus(t, 'ACTIVE')"><i class="bi bi-check-circle"></i></button>
                      <button v-if="t.status !== 'SUSPENDED'" class="btn btn-sm btn-outline-danger" title="Suspend / Reject" aria-label="Suspend" @click="updateStatus(t, 'SUSPENDED')"><i class="bi bi-pause-circle"></i></button>
                      <button v-else class="btn btn-sm btn-outline-success" title="Activate" aria-label="Activate" @click="updateStatus(t, 'ACTIVE')"><i class="bi bi-play-circle"></i></button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Announcements Section -->
      <div id="announcements-section" class="card shadow-sm border-0 rounded-4 mt-4">
        <div class="card-header bg-dark text-white rounded-top-4 py-2 px-3 d-flex align-items-center justify-content-between">
          <span><i class="bi bi-megaphone me-2"></i>System Announcements</span>
          <div class="d-flex align-items-center gap-2">
            <span class="badge bg-warning text-dark">{{ anns.filter((a) => a.active).length }} active</span>
            <button class="btn btn-sm btn-light py-0" @click="openAnn()"><i class="bi bi-plus-lg me-1"></i>Post</button>
          </div>
        </div>
        <div class="card-body">
          <div v-if="!anns.length" class="text-muted small text-center py-3">Walang announcements pa.</div>
          <div v-else class="d-flex flex-column gap-2 announcements-scroll">
            <div v-for="a in anns" :key="a._id" class="d-flex align-items-start gap-2 p-2 border rounded-3 small" :class="a.active ? '' : 'opacity-50'">
              <span :class="['badge', annTypeColors[a.type]]" style="font-size: 0.6rem; white-space: nowrap;">{{ a.type }}</span>
              <div class="flex-grow-1">
                <div class="fw-semibold">{{ a.title }}</div>
                <div v-if="a.body" style="white-space: pre-line;">{{ a.body }}</div>
                <div class="text-muted" style="font-size: 0.65rem;">
                  {{ fmt(a.createdAt) }} — {{ a.active ? "🟢 Active" : "⚫ Inactive" }}
                  · {{ a.tenant ? a.tenant.businessName : "Lahat" }}<template v-if="a.showOnLogin"> · login page</template>
                  <template v-if="a.startsAt || a.endsAt"> · {{ a.startsAt ? fmt(a.startsAt) : "ngayon" }} → {{ a.endsAt ? fmt(a.endsAt) : "walang dulo" }}</template>
                </div>
              </div>
              <div class="d-flex gap-1">
                <button class="btn btn-sm btn-outline-primary" title="Edit" aria-label="Edit" @click="openAnn(a)"><i class="bi bi-pencil"></i></button>
                <button :class="['btn btn-sm', a.active ? 'btn-outline-secondary' : 'btn-outline-success']" :title="a.active ? 'Deactivate' : 'Activate'" :aria-label="a.active ? 'Deactivate' : 'Activate'" @click="toggleAnn(a)"><i :class="a.active ? 'bi bi-eye-slash' : 'bi bi-eye'"></i></button>
                <button class="btn btn-sm btn-outline-danger" title="Burahin" aria-label="Burahin" @click="delAnn(a)"><i class="bi bi-trash"></i></button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Multi-branch: mga hiling na branch -->
      <div id="branches-section" class="card shadow-sm border-0 rounded-4 mt-4">
        <div class="card-header bg-dark text-white rounded-top-4 py-2 px-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <span><i class="bi bi-diagram-3 me-2"></i>Mga hiling na branch</span>
          <div class="d-flex align-items-center gap-2">
            <span v-if="branchPending" class="badge bg-warning text-dark">{{ branchPending }} naghihintay</span>
            <select v-model="branchFilter" class="form-select form-select-sm" style="width: auto;" aria-label="Status ng hiling" @change="fetchBranchRequests">
              <option value="PENDING">Naghihintay</option><option value="APPROVED">Naaprubahan</option><option value="REJECTED">Na-reject</option><option value="CANCELLED">Kinansela</option><option value="">Lahat</option>
            </select>
          </div>
        </div>
        <div class="card-body">
          <div v-if="!branchReqs.length" class="text-muted small text-center py-3">Walang hiling.</div>
          <div v-else class="table-responsive">
            <table class="table table-sm align-middle small mb-0">
              <thead class="table-light"><tr><th>Main</th><th>Bagong branch</th><th>Address / Contact</th><th>Bayad pagkatapos ng trial</th><th>Petsa</th><th class="text-end">Aksyon</th></tr></thead>
              <tbody>
                <tr v-for="r in branchReqs" :key="r._id">
                  <td class="fw-semibold">{{ r.mainName }}<div class="text-muted fw-normal">{{ r.mainSlug }} · {{ HUB_LABELS[r.hub] || r.hub }}</div></td>
                  <td>{{ r.businessName }}<div><code>{{ r.slug }}</code></div><div v-if="r.note" class="text-muted">"{{ r.note }}"</div></td>
                  <td>{{ r.address || "—" }}<div class="text-muted">{{ r.contactNumber }}</div></td>
                  <td>
                    <template v-if="r.billing">
                      {{ formatPeso(r.billing.monthlyFee) }} + {{ r.billing.branchFee === null ? "(walang branch fee)" : formatPeso(r.billing.branchFee) + " × branch" }}
                      <div class="text-muted">{{ r.billing.branches.length }} branch na ngayon</div>
                    </template>
                  </td>
                  <td class="text-nowrap">{{ new Date(r.createdAt).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" }) }}<div class="text-muted">{{ r.requestedByName }}</div></td>
                  <td class="text-end">
                    <template v-if="r.status === 'PENDING'">
                      <div class="input-group input-group-sm justify-content-end mb-1" style="max-width: 11rem; margin-left: auto;">
                        <span class="input-group-text">Trial</span>
                        <input v-model.number="trialDays[r._id]" type="number" min="0" max="365" class="form-control" aria-label="Araw ng trial" />
                        <span class="input-group-text">araw</span>
                      </div>
                      <button class="btn btn-success btn-sm py-0 me-1" @click="approveBranch(r)"><i class="bi bi-check-circle me-1"></i>Approve</button>
                      <button class="btn btn-outline-danger btn-sm py-0" @click="rejectBranch(r)">Reject</button>
                    </template>
                    <template v-else>
                      <span class="badge" :class="{ APPROVED: 'bg-success', REJECTED: 'bg-danger', CANCELLED: 'bg-secondary' }[r.status]">{{ r.status }}</span>
                      <div v-if="r.reason" class="text-danger">{{ r.reason }}</div>
                      <div v-if="r.trialDays !== null && r.status === 'APPROVED'" class="text-muted">{{ r.trialDays }} araw na trial</div>
                    </template>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Billing & Payments Section -->
      <div id="billing-section" class="card shadow-sm border-0 rounded-4 mt-4">
        <div class="card-header bg-dark text-white rounded-top-4 py-2 px-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <span><i class="bi bi-cash-coin me-2"></i>Billing &amp; Payments</span>
          <span v-if="paymentsPending" class="badge bg-warning text-dark">{{ paymentsPending }} pending</span>
        </div>
        <div class="card-body">
          <!-- GCash Settings kada hub -->
          <div class="mb-4">
            <div class="fw-semibold small mb-1"><i class="bi bi-qr-code me-1"></i>GCash Receiving Info (kada hub)</div>
            <div class="small text-muted mb-2">Ito ang lalabas sa Billing page ng mga negosyo sa hub na iyon. Ang naka-"pareho" na hub ay susunod sa site na binuksan nila.</div>
            <div v-for="g in gcashRows" :key="g.hub" class="row g-2 align-items-end mb-3">
              <div class="col-12 small fw-semibold">{{ g.label }}</div>
              <div class="col-6 col-md-3"><label class="form-label small mb-1" :for="`gNum-${g.hub}`">GCash Number</label><input :id="`gNum-${g.hub}`" v-model="g.info.gcashNumber" type="text" class="form-control form-control-sm" placeholder="0917..." /></div>
              <div class="col-6 col-md-3"><label class="form-label small mb-1" :for="`gName-${g.hub}`">Account Name</label><input :id="`gName-${g.hub}`" v-model="g.info.gcashName" type="text" class="form-control form-control-sm" placeholder="Juan D." /></div>
              <div class="col-9 col-md-5"><label class="form-label small mb-1" :for="`gQr-${g.hub}`">QR Image (optional)</label><input :id="`gQr-${g.hub}`" v-model="g.info.qrImageUrl" type="text" class="form-control form-control-sm" :placeholder="`${g.sampleQr} o https://...`" /></div>
              <div class="col-3 col-md-1 text-center"><img v-if="g.info.qrImageUrl" :src="g.info.qrImageUrl" :alt="`QR ng ${g.label}`" class="rounded border" style="width: 48px; height: 48px; object-fit: contain;" /></div>
              <div v-if="g.usesMain" class="col-12 small text-danger"><i class="bi bi-exclamation-triangle me-1"></i>Wala pang number at QR — ang GCash ng {{ HUB_LABELS.rdt }} muna ang nakikita ng mga negosyo ng {{ g.label }}.</div>
            </div>
            <button class="btn btn-dark btn-sm" :disabled="billingSaving" @click="saveBillingSettings"><i class="bi bi-save me-1"></i>Save</button>
          </div>

          <!-- Default na Monthly Fee ng bagong tenant kada hub -->
          <div class="row g-2 align-items-end mb-4 border-top pt-3">
            <div class="col-12"><div class="fw-semibold small mb-1"><i class="bi bi-diagram-3 me-1"></i>Default Monthly Fee ng bagong negosyo (kada hub)</div>
              <div class="small text-muted">Ilalagay ito sa bagong register/gawang tenant. Puwede pa ring palitan kada tenant sa ibaba.</div></div>
            <div v-for="(lbl, h) in HUB_LABELS" :key="h" class="col-6 col-md-3">
              <label class="form-label small mb-1" :for="`dfee-${h}`">{{ lbl }} (₱)</label>
              <input :id="`dfee-${h}`" v-model.number="billingSettings.defaultFees[h]" type="number" min="0" step="0.01" class="form-control form-control-sm" />
            </div>
            <div class="col-12 col-md-2"><button class="btn btn-dark btn-sm w-100" :disabled="billingSaving" @click="saveBillingSettings"><i class="bi bi-save me-1"></i>Save</button></div>
          </div>

          <!-- Default na bayad kada branch (multi-branch) -->
          <div class="row g-2 align-items-end mb-4 border-top pt-3">
            <div class="col-12"><div class="fw-semibold small mb-1"><i class="bi bi-diagram-3 me-1"></i>Default na bayad kada branch kada buwan (kada hub)</div>
              <div class="small text-muted">Idinadagdag sa bayarin ng main para sa bawat branch na tapos na ang trial. Blangko = hindi pa nakatakda (₱0). Pwedeng palitan kada main sa ibaba.</div></div>
            <div v-for="(lbl, h) in HUB_LABELS" :key="h" class="col-6 col-md-3">
              <label class="form-label small mb-1" :for="`bfee-${h}`">{{ lbl }} (₱)</label>
              <input :id="`bfee-${h}`" v-model="billingSettings.defaultBranchFees[h]" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="blangko" />
            </div>
            <div class="col-12 col-md-2"><button class="btn btn-dark btn-sm w-100" :disabled="billingSaving" @click="saveBillingSettings"><i class="bi bi-save me-1"></i>Save</button></div>
          </div>

          <!-- Set Monthly Fee -->
          <div class="row g-2 align-items-end mb-4 border-top pt-3">
            <div class="col-12"><div class="fw-semibold small mb-1"><i class="bi bi-tag me-1"></i>Set Monthly Fee</div></div>
            <div class="col-12 col-md-5">
              <label class="form-label small mb-1" for="feeT">Tenant</label>
              <select id="feeT" v-model="feeForm.tenantId" class="form-select form-select-sm" @change="pickFeeTenant">
                <option value="">Pumili ng tenant...</option>
                <option v-for="t in tenants" :key="t._id" :value="t._id">{{ t.businessName }}</option>
              </select>
            </div>
            <div class="col-6 col-md-2"><label class="form-label small mb-1" for="feeA">Monthly Fee (₱)</label><input id="feeA" v-model="feeForm.monthlyFee" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="0.00" /></div>
            <div class="col-6 col-md-2"><label class="form-label small mb-1" for="feeB">Kada branch (₱)</label><input id="feeB" v-model="feeForm.branchFee" type="number" min="0" step="0.01" class="form-control form-control-sm" placeholder="default" /></div>
            <div class="col-12 col-md-3"><button class="btn btn-primary btn-sm w-100" :disabled="!feeForm.tenantId" @click="saveMonthlyFee"><i class="bi bi-save me-1"></i>Save Fee</button></div>
          </div>

          <!-- Payments List -->
          <div class="d-flex align-items-center justify-content-between border-top pt-3 mb-2 flex-wrap gap-2">
            <div class="fw-semibold small"><i class="bi bi-receipt me-1"></i>Payment Records</div>
            <div class="d-flex align-items-center gap-2">
              <select v-model="paymentFilter" class="form-select form-select-sm" style="width: 140px;" aria-label="Status ng bayad" @change="fetchPayments">
                <option value="">All</option><option value="PENDING">Pending</option><option value="VERIFIED">Verified</option><option value="REJECTED">Rejected</option>
              </select>
              <button class="btn btn-sm btn-outline-secondary" title="I-refresh" aria-label="I-refresh ang payments" @click="fetchPayments"><i class="bi bi-arrow-clockwise"></i></button>
            </div>
          </div>
          <div v-if="!payments.length" class="text-center text-muted py-4 small">Walang payment records.</div>
          <div v-else class="table-responsive">
            <table class="table table-hover table-sm mb-0 small align-middle">
              <thead class="table-light">
                <tr><th class="ps-2">Business</th><th class="text-end">Amount</th><th>Reference</th><th>Date</th><th>Period</th><th class="text-center">Status</th><th class="text-center">Actions</th></tr>
              </thead>
              <tbody>
                <tr v-for="p in payments" :key="p.id">
                  <td class="ps-2 fw-semibold">{{ p.businessName }}<div class="text-muted fw-normal" style="font-size: 0.68rem;">{{ p.submittedBy }} · {{ fmt(p.createdAt) }}</div></td>
                  <td class="text-end">{{ formatPeso(p.amount) }}</td>
                  <td class="text-muted">{{ p.referenceNumber }}</td>
                  <td class="text-muted">{{ p.paymentDate || "—" }}</td>
                  <td class="text-muted">{{ p.periodCovered || "—" }}</td>
                  <td class="text-center">
                    <span :class="['badge', paymentStatusColors[p.status] || 'bg-secondary']">{{ p.status }}</span>
                    <div v-if="p.status === 'REJECTED' && p.remarks" class="text-danger" style="font-size: 0.68rem;">{{ p.remarks }}</div>
                  </td>
                  <td class="text-center">
                    <div v-if="p.status === 'PENDING'" class="d-flex gap-1 justify-content-center">
                      <button class="btn btn-sm btn-success py-0 px-2" title="Verify" aria-label="Verify" @click="verifyPayment(p)"><i class="bi bi-check-lg"></i></button>
                      <button class="btn btn-sm btn-outline-danger py-0 px-2" title="Reject" aria-label="Reject" @click="rejectPayment(p)"><i class="bi bi-x-lg"></i></button>
                    </div>
                    <span v-else-if="p.status === 'VERIFIED'" class="text-muted" style="font-size: 0.7rem;" :title="fmt(p.verifiedAt)">✓ {{ p.verifiedBy || "verified" }}<template v-if="p.extendedTo"> → {{ p.extendedTo }}</template></span>
                    <span v-else class="text-muted">—</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Activity Logs Section -->
      <div id="activity-logs-section" class="card shadow-sm border-0 rounded-4 mt-4">
        <div class="card-header bg-dark text-white rounded-top-4 py-2 px-3 d-flex align-items-center justify-content-between">
          <span><i class="bi bi-journal-text me-2"></i>Activity Logs</span>
          <span class="badge bg-secondary">{{ activityLogs.length }}</span>
        </div>
        <div class="card-body">
          <div class="row g-2 align-items-end mb-3">
            <div class="col-12 col-md-5">
              <label class="form-label small fw-semibold mb-1" for="logT">Tenant</label>
              <select id="logT" v-model="activityTenantId" class="form-select form-select-sm" @change="fetchActivityLogs">
                <option value="">Lahat ng tenant</option>
                <option v-for="t in tenants" :key="t._id" :value="t._id">{{ t.businessName }}</option>
              </select>
            </div>
            <div class="col-8 col-md-4">
              <label class="form-label small fw-semibold mb-1" for="logD">Petsa</label>
              <input id="logD" v-model="activityDate" type="date" class="form-control form-control-sm" @change="fetchActivityLogs" />
            </div>
            <div class="col-4 col-md-3"><button class="btn btn-dark btn-sm w-100" :disabled="activityLoading" @click="fetchActivityLogs"><i class="bi bi-search me-1"></i>Load</button></div>
          </div>
          <div v-if="activityLoading" class="text-center py-3"><span class="spinner-border spinner-border-sm"></span></div>
          <div v-else-if="!activityLogs.length" class="text-center text-muted py-3 small">Walang logs sa petsang ito.</div>
          <div v-else class="table-responsive logs-scroll">
            <table class="table table-hover table-sm mb-0 small align-middle">
              <thead class="table-light">
                <tr><th class="ps-3">User</th><th>Business</th><th class="text-center">Event</th><th>Login Time</th><th>Logout Time</th><th>Duration</th><th>IP Address</th><th>Device</th></tr>
              </thead>
              <tbody>
                <tr v-for="l in activityLogs" :key="l.id">
                  <td class="ps-3 fw-semibold">{{ l.username }}</td>
                  <td>{{ l.businessName }}</td>
                  <td class="text-center"><span :class="['badge', LOG_CLS[l.event] || 'bg-secondary']">{{ l.event }}</span></td>
                  <td class="text-nowrap">{{ fmt(l.at) }}</td>
                  <td class="text-nowrap">{{ l.logoutAt ? fmt(l.logoutAt) : "—" }}</td>
                  <td>{{ duration(l.sessionDurationMinutes) }}</td>
                  <td class="text-muted">{{ l.ip || "—" }}</td>
                  <td class="text-muted text-truncate" style="max-width: 160px;" :title="l.userAgent">{{ device(l.userAgent) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Security Section -->
      <div id="security-section" class="card shadow-sm border-0 rounded-4 mt-4">
        <div class="card-header bg-dark text-white rounded-top-4 py-2 px-3 d-flex align-items-center justify-content-between">
          <span><i class="bi bi-shield-lock me-2"></i>Security Monitor</span>
          <button class="btn btn-sm btn-light py-0" @click="loadMon"><i class="bi bi-arrow-clockwise me-1"></i>Refresh</button>
        </div>
        <div class="card-body">
          <div v-if="!mon" class="text-center text-muted py-3"><span class="spinner-border spinner-border-sm"></span></div>
          <template v-else>
            <h6 class="fw-bold small"><i class="bi bi-exclamation-triangle text-danger me-1"></i>Sunod-sunod na maling login (huling 1 oras, ≥3)</h6>
            <div v-if="!mon.failedBursts.length" class="small text-muted mb-3">Wala.</div>
            <div v-else class="table-responsive">
              <table class="table table-sm small mb-3">
                <thead class="table-light"><tr><th>Tenant</th><th>Username</th><th>IP</th><th class="text-end">Subok</th><th>Huli</th></tr></thead>
                <tbody><tr v-for="(f, i) in mon.failedBursts" :key="i" class="table-danger"><td>{{ f.tenant }}</td><td>{{ f.username }}</td><td>{{ f.ip }}</td><td class="text-end fw-bold">{{ f.attempts }}</td><td>{{ fmt(f.last) }}</td></tr></tbody>
              </table>
            </div>
            <h6 class="fw-bold small"><i class="bi bi-people me-1"></i>Mga nag-login ngayong araw</h6>
            <div v-if="!mon.activeSessions.length" class="small text-muted mb-3">Wala.</div>
            <div v-else class="table-responsive">
              <table class="table table-sm small mb-3">
                <thead class="table-light"><tr><th>Tenant</th><th>User</th><th class="text-end">Sessions</th><th class="text-end">Devices (IP)</th><th>Huling login</th></tr></thead>
                <tbody><tr v-for="(s, i) in mon.activeSessions" :key="i" :class="{ 'table-warning': s.multiDevice }">
                  <td>{{ s.tenant }}</td><td>{{ s.username }}</td><td class="text-end">{{ s.sessions }}</td>
                  <td class="text-end">{{ s.devices }} <i v-if="s.multiDevice" class="bi bi-phone-flip" title="Maraming device"></i></td><td>{{ fmt(s.last) }}</td>
                </tr></tbody>
              </table>
            </div>
            <h6 class="fw-bold small"><i class="bi bi-list-ul me-1"></i>Mga huling pangyayari (24 oras)</h6>
            <div class="table-responsive logs-scroll">
              <table class="table table-sm small mb-0">
                <thead class="table-light"><tr><th>Kailan</th><th>Event</th><th>Tenant</th><th>User</th><th>IP</th></tr></thead>
                <tbody><tr v-for="(r, i) in mon.recent" :key="i">
                  <td class="text-nowrap">{{ fmt(r.at) }}</td><td><span class="badge" :class="LOG_CLS[r.event] || 'bg-secondary'">{{ r.event }}</span></td>
                  <td>{{ r.tenant }}</td><td>{{ r.username }}</td><td class="text-muted">{{ r.ip }}</td>
                </tr></tbody>
              </table>
            </div>
          </template>
        </div>
      </div>

      <!-- Usage Section (LPG) -->
      <div id="usage-section" class="card shadow-sm border-0 rounded-4 mt-4 mb-4">
        <div class="card-header bg-dark text-white rounded-top-4 py-2 px-3 d-flex align-items-center justify-content-between">
          <span><i class="bi bi-speedometer me-2"></i>Usage (free tier)</span>
          <button class="btn btn-sm btn-light py-0" :disabled="usageLoading" @click="loadUsage"><i class="bi bi-arrow-clockwise me-1"></i>{{ usage ? "Refresh" : "Load" }}</button>
        </div>
        <div class="card-body">
          <small class="text-muted d-block mb-3">Gamit kumpara sa limits ng free tier. Kinukuha lang kapag pinindot (hindi nagdadagdag ng load).<template v-if="usage"> Huling kuha: {{ fmt(usage.at) }}</template></small>
          <div v-if="usageLoading" class="text-center text-muted py-3"><span class="spinner-border spinner-border-sm"></span></div>
          <div v-else-if="!usage" class="text-center text-muted small py-2">Pindutin ang Load.</div>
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
              </div>
              <div class="col-12 col-lg-6">
                <h6 class="fw-bold small">Kada tenant (pinakamarami muna)</h6>
                <table class="table table-sm small mb-0">
                  <thead class="table-light"><tr><th>Negosyo</th><th>Status</th><th class="text-end">Benta</th><th class="text-end">Customers</th></tr></thead>
                  <tbody><tr v-for="x in usage.perTenant" :key="x.slug"><td>{{ x.name }} <span class="text-muted">({{ x.slug }})</span></td><td><span class="badge" :class="statusColors[x.status]">{{ x.status }}</span></td><td class="text-end">{{ x.sales.toLocaleString() }}</td><td class="text-end">{{ x.customers.toLocaleString() }}</td></tr></tbody>
                </table>
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>

    <!-- Edit Account Status (naka-stage → Apply Changes) -->
    <AppModal v-if="editModal.show" title="Edit Account Status" icon="bi-pencil" @close="editModal.show = false">
      <div class="small text-muted mb-2">{{ editModal.tenant.businessName }} — ma-a-apply kapag pinindot ang <strong>Apply Changes</strong>.</div>
      <div class="mb-3"><label class="form-label small fw-semibold" for="emS">Status</label>
        <select id="emS" v-model="editModal.status" class="form-select">
          <option value="PENDING">Pending Approval</option><option value="TRIAL">Trial</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="EXPIRED">Expired (Billing page lang)</option>
        </select></div>
      <div class="mb-3"><label class="form-label small fw-semibold" for="emP">Plan</label>
        <select id="emP" v-model="editModal.plan" class="form-select"><option value="TRIAL">Trial</option><option value="BASIC">Basic</option><option value="STANDARD">Standard</option></select></div>
      <div class="mb-3"><label class="form-label small fw-semibold" for="emT">Trial End Date</label><input id="emT" v-model="editModal.trialEndDate" type="date" class="form-control" /></div>
      <div class="mb-1"><label class="form-label small fw-semibold" for="emE">Subscription End Date</label><input id="emE" v-model="editModal.subscriptionEndDate" type="date" class="form-control" /></div>
      <div class="form-text">Kapag lumampas ang Subscription End at naka-ON ang Auto reminder, Billing page lang ang mabubuksan ng tenant. May paalala 3 araw bago.</div>
      <template #footer>
        <button class="btn btn-secondary btn-sm" @click="editModal.show = false">Cancel</button>
        <button class="btn btn-warning btn-sm fw-semibold" @click="saveEditModal"><i class="bi bi-save me-1"></i>Save</button>
      </template>
    </AppModal>

    <!-- Reset admin password -->
    <AppModal v-if="resetModal.show" title="Reset Admin Password" icon="bi-key" @close="resetModal.show = false">
      <div v-if="resetModal.err" class="alert alert-danger py-2 small">{{ resetModal.err }}</div>
      <p class="small mb-2">Bagong password ng ADMIN ng <strong>{{ resetModal.tenant.businessName }}</strong>. Mala-logout siya sa lahat ng device.</p>
      <label class="form-label small fw-semibold" for="rpw">Bagong password (min. 8)</label>
      <input id="rpw" v-model="resetModal.password" type="text" autocomplete="new-password" class="form-control" />
      <template #footer>
        <button class="btn btn-light btn-sm" @click="resetModal.show = false">Cancel</button>
        <button class="btn btn-warning btn-sm fw-semibold" :disabled="resetModal.busy || resetModal.password.length < 8" @click="doResetPassword">Reset</button>
      </template>
    </AppModal>

    <!-- Forced message -->
    <AppModal v-if="noticeModal.show" title="Forced Message" icon="bi-megaphone" @close="noticeModal.show = false">
      <div class="small mb-2">Para sa: <span class="fw-semibold">{{ noticeModal.tenant.businessName }}</span></div>
      <p class="small text-muted mb-1">Full-screen na mensahe sa lahat ng user ng negosyong ito. Mala-logout sila kapag isinara.</p>
      <label class="form-label small fw-semibold" for="fmsg">Message</label>
      <textarea id="fmsg" v-model="noticeModal.message" rows="3" maxlength="1000" class="form-control" placeholder="hal. May hindi pa bayad na subscription…"></textarea>
      <template #footer>
        <button v-if="noticeModal.tenant.forcedMessage" class="btn btn-outline-secondary btn-sm me-auto" @click="sendNotice(true)">Tanggalin</button>
        <button class="btn btn-light btn-sm" @click="noticeModal.show = false">Cancel</button>
        <button class="btn btn-danger btn-sm fw-semibold" :disabled="!noticeModal.message.trim()" @click="sendNotice(false)">Ipadala</button>
      </template>
    </AppModal>

    <!-- View Details -->
    <AppModal v-if="detail" :title="detail.tenant.businessName" icon="bi-building" size="modal-lg" @close="detail = null">
      <div v-if="dErr" class="alert alert-danger py-2 small">{{ dErr }}</div>
      <div class="row g-2 small mb-2">
        <div class="col-6 col-md-3"><div class="text-muted">Status</div><span :class="['badge', statusColors[detail.tenant.status]]">{{ detail.tenant.status }}</span></div>
        <div class="col-6 col-md-3"><div class="text-muted">Plan</div><span :class="['badge', planColors[detail.tenant.plan] || 'bg-secondary']">{{ detail.tenant.plan }}</span></div>
        <div class="col-6 col-md-3"><div class="text-muted">Trial End</div><div>{{ detail.tenant.trialEndDate || "—" }}</div></div>
        <div class="col-6 col-md-3"><div class="text-muted">Sub End</div><div>{{ detail.tenant.subscriptionEndDate || "—" }}</div></div>
        <div class="col-6 col-md-3"><div class="text-muted">Business ID</div><div class="fw-semibold">{{ detail.tenant.slug }}</div></div>
        <div class="col-6 col-md-3"><div class="text-muted">Source</div><div>{{ detail.tenant.source }}</div></div>
        <div class="col-6 col-md-3"><div class="text-muted">Ginawa</div><div>{{ fmt(detail.tenant.createdAt) }}</div></div>
        <div class="col-6 col-md-3"><div class="text-muted">Last Login</div><div>{{ formatLastLogin(detail.tenant.lastLoginAt) }}</div></div>
      </div>
      <hr class="my-2">
      <div class="row g-2 small">
        <div class="col-md-6"><label class="form-label fw-semibold mb-0">Pangalan</label><input v-model="dEdit.businessName" class="form-control form-control-sm" /></div>
        <div class="col-md-6"><label class="form-label fw-semibold mb-0">May-ari</label><input v-model="dEdit.ownerName" class="form-control form-control-sm" /></div>
        <div class="col-md-6"><label class="form-label fw-semibold mb-0">Contact</label><input v-model="dEdit.contactNumber" class="form-control form-control-sm" /></div>
        <div class="col-md-6"><label class="form-label fw-semibold mb-0">Messenger ID / Name</label><input v-model="dEdit.messenger" class="form-control form-control-sm" /></div>
        <div class="col-md-6"><label class="form-label fw-semibold mb-0">Email</label><input v-model="dEdit.email" class="form-control form-control-sm" /></div>
        <div class="col-12"><label class="form-label fw-semibold mb-0">Address</label><input v-model="dEdit.address" class="form-control form-control-sm" /></div>
        <div class="col-md-6"><label class="form-label fw-semibold mb-0" for="dHub">Hub (site)</label>
          <select id="dHub" v-model="dEdit.hub" class="form-select form-select-sm"><option v-for="(lbl, h) in TENANT_HUB_LABELS" :key="h" :value="h">{{ lbl }}</option></select>
          <div class="form-text">Sa site lang ng hub na ito makaka-login ang negosyo ("Pareho" = sa lahat ng site).</div></div>
        <div class="col-12"><small class="text-muted">Compliance (reference lang)</small></div>
        <div class="col-6 col-md-3"><label class="form-label mb-0">DOE SCC No.</label><input v-model="dEdit.compliance.doeSccNumber" class="form-control form-control-sm" /></div>
        <div class="col-6 col-md-3"><label class="form-label mb-0">Dealer permit</label><input v-model="dEdit.compliance.dealerPermit" class="form-control form-control-sm" /></div>
        <div class="col-6 col-md-3"><label class="form-label mb-0">BFP cert</label><input v-model="dEdit.compliance.bfpCert" class="form-control form-control-sm" /></div>
        <div class="col-6 col-md-3"><label class="form-label mb-0">DTI / Business permit</label><input v-model="dEdit.compliance.dtiPermit" class="form-control form-control-sm" /></div>
      </div>

      <hr>
      <h6 class="fw-bold small mb-1"><i class="bi bi-people me-1"></i>Users</h6>
      <table class="table table-sm small mb-0">
        <tbody>
          <tr v-for="u in detail.users" :key="u._id" :class="{ 'opacity-50': !u.active }">
            <td>{{ u.username }} <span class="text-muted">{{ u.fullName }}</span></td>
            <td class="text-center"><span :class="u.role === 'ADMIN' ? 'badge bg-primary' : 'badge bg-secondary'">{{ u.role }}</span></td>
            <td class="text-end">
              <button v-if="u.active && ['ADMIN', 'STAFF'].includes(u.role) && ['ACTIVE', 'TRIAL', 'EXPIRED'].includes(detail.tenant.status)" class="btn btn-sm btn-outline-warning" @click="viewAs(u)">
                <i class="bi bi-eye me-1"></i>View as {{ u.role }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <div class="form-text">Max 1 oras ang impersonation; may tatak na [SA] ang mga gagawin mo, at nakatala sa logs.</div>

      <hr>
      <h6 class="fw-bold small mb-1"><i class="bi bi-clock-history me-1"></i>Login history (90 araw)</h6>
      <div v-if="!loginHist.length" class="small text-muted">Walang login.</div>
      <div v-else class="logs-scroll">
        <table class="table table-sm small mb-0">
          <thead class="table-light"><tr><th>User</th><th>Login</th><th>Logout</th><th>Duration</th><th>Device</th></tr></thead>
          <tbody><tr v-for="l in loginHist" :key="l.id"><td>{{ l.username }}</td><td class="text-nowrap">{{ fmt(l.at) }}</td><td class="text-nowrap">{{ l.logoutAt ? fmt(l.logoutAt) : "—" }}</td><td>{{ duration(l.sessionDurationMinutes) }}</td><td class="text-muted">{{ device(l.userAgent) }}</td></tr></tbody>
        </table>
      </div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="detail = null">Isara</button>
        <button class="btn btn-primary btn-sm fw-semibold" @click="saveDetails">Save</button>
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
        <div class="col-12"><label class="form-label mb-0" for="nHub">Hub (site)</label>
          <select id="nHub" v-model="nf.hub" class="form-select form-select-sm"><option v-for="(lbl, h) in TENANT_HUB_LABELS" :key="h" :value="h">{{ lbl }}</option></select></div>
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
        <div class="col-5"><label class="form-label fw-semibold mb-0">Type</label><select v-model="af.type" class="form-select form-select-sm"><option v-for="x in TYPES" :key="x">{{ x }}</option></select></div>
        <div class="col-7"><label class="form-label fw-semibold mb-0">Para kanino</label>
          <select v-model="af.tenant" class="form-select form-select-sm"><option value="">Lahat ng negosyo</option>
            <option v-for="t in tenants" :key="t._id" :value="t._id">{{ t.businessName }}</option></select></div>
        <div class="col-12"><label class="form-label fw-semibold mb-0">Title *</label><input v-model="af.title" maxlength="120" class="form-control form-control-sm" /></div>
        <div class="col-12"><label class="form-label fw-semibold mb-0">Message</label><textarea v-model="af.body" rows="3" maxlength="2000" class="form-control form-control-sm" placeholder="hal. System maintenance sa May 30, 10PM–12AM…"></textarea></div>
        <div class="col-6"><label class="form-label mb-0">Simula (PHT)</label><input v-model="af.startsAt" type="datetime-local" class="form-control form-control-sm" /></div>
        <div class="col-6"><label class="form-label mb-0">Hanggang (PHT)</label><input v-model="af.endsAt" type="datetime-local" class="form-control form-control-sm" /></div>
        <div class="col-6 form-check form-switch ms-2"><input id="aAct" v-model="af.active" class="form-check-input" type="checkbox" /><label class="form-check-label" for="aAct">Active</label></div>
        <div v-if="!af.tenant" class="col-5 form-check form-switch"><input id="aLogin" v-model="af.showOnLogin" class="form-check-input" type="checkbox" /><label class="form-check-label" for="aLogin">Ipakita sa login page</label></div>
      </div>
      <template #footer>
        <button class="btn btn-light btn-sm" @click="aOpen = false">Cancel</button>
        <button class="btn btn-dark btn-sm fw-semibold" :disabled="!af.title || af.title.length < 3" @click="saveAnn"><i class="bi bi-megaphone me-1"></i>Post</button>
      </template>
    </AppModal>
  </div>
</template>

<style scoped>
/* Jump links sa navbar (gaya ng WRS) */
.custom-nav-links {
  background-color: rgba(255, 255, 255, 0.05);
  padding: 0.3rem 1rem;
  border-radius: 50px;
  border: 1px solid rgba(255, 255, 255, 0.1);
}
.nav-link-jump {
  color: #adb5bd !important;
  font-size: 0.8rem;
  font-weight: 500;
  text-decoration: none !important;
  padding: 0.2rem 0.5rem;
  transition: color 0.2s ease, background-color 0.2s ease;
  border-radius: 4px;
}
.nav-link-jump:hover { color: #ffc107 !important; background-color: rgba(255, 193, 7, 0.1); }
.nav-divider { color: rgba(255, 255, 255, 0.2); font-size: 0.8rem; pointer-events: none; }

#all-accounts-section, #announcements-section, #branches-section, #billing-section, #activity-logs-section, #security-section, #usage-section {
  scroll-margin-top: 4.5rem;
}

/* All Accounts — fixed height + scroll + sticky header */
.accounts-scroll { max-height: 48vh; overflow: auto; }
.accounts-scroll thead th {
  position: sticky; top: 0; z-index: 3;
  background-color: #f8f9fa;
  box-shadow: inset 0 -1px 0 #dee2e6;
}
.announcements-scroll { max-height: 32vh; overflow-y: auto; padding-right: 0.25rem; }
.logs-scroll { max-height: 40vh; overflow: auto; }
@media (max-width: 768px) {
  .accounts-scroll { max-height: 60vh; }
  .announcements-scroll { max-height: 28vh; }
}
</style>
