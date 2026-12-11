<script setup>
// Header: estado ng offline mode (Offline / naghihintay na benta / tinanggihan) + listahan
import { ref, computed } from "vue";
import { useAuthStore } from "../stores/auth.js";
import AppModal from "./AppModal.vue";
import { formatPeso } from "../composables/useMoney.js";
import { offline, syncNow, outboxItems, dismissFailed, dismissCashCount } from "../offline/sync.js";

defineProps({ dark: { type: Boolean, default: false } }); // dark = asul na mobile top bar
const auth = useAuthStore();
const open = ref(false);
const items = ref([]);
const cashFailed = computed(() => offline.cashPending.filter((c) => c.failed));
const pendingAll = computed(() => offline.pending + offline.cashPending.filter((c) => !c.failed).length);
const failedAll = computed(() => offline.failed.length + cashFailed.value.length);
const show = computed(() => !offline.online || pendingAll.value > 0 || failedAll.value > 0 || offline.syncing);
const fmt = (d) => new Date(d).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" });

async function openList() {
  items.value = await outboxItems(auth);
  open.value = true;
}
async function sendNow() {
  await syncNow(auth);
  items.value = await outboxItems(auth);
}
async function dismissCash(c) {
  if (!confirm(`Alisin ang Cash Count ng ${c.day}? Bilangin ulit sa Cash Count kung kailangan.`)) return;
  await dismissCashCount(auth, c.day);
}
async function dismiss(it) {
  if (!confirm(`Alisin ang benta ni ${it.summary?.customerName || "Walk-in"} (${formatPeso(it.summary?.amountDue || 0)})? Hindi na ito maitatala; i-encode ulit nang mano-mano kung kailangan.`)) return;
  await dismissFailed(auth, it.clientId);
  items.value = await outboxItems(auth);
}
</script>

<template>
  <button v-if="show" type="button" class="btn btn-sm text-nowrap"
    :class="failedAll ? 'btn-danger' : !offline.online ? (dark ? 'btn-warning' : 'btn-outline-warning text-dark') : (dark ? 'btn-light' : 'btn-outline-primary')"
    :title="!offline.online ? 'Offline — ipapadala ang benta pagbalik ng internet' : 'Mga offline na benta'" @click="openList">
    <span v-if="offline.syncing" class="spinner-border spinner-border-sm me-1"></span>
    <i v-else :class="['bi', offline.online ? 'bi-cloud-arrow-up' : 'bi-wifi-off', 'me-1']"></i>
    <template v-if="!offline.online">Offline</template>
    <span v-if="pendingAll" :class="{ 'ms-1': !offline.online }">{{ pendingAll }}</span>
    <span v-if="failedAll" class="ms-1"><i class="bi bi-exclamation-triangle-fill"></i> {{ failedAll }}</span>
  </button>

  <AppModal v-if="open" title="Mga offline na benta" icon="bi-cloud-arrow-up" @close="open = false">
    <div class="small mb-2" :class="offline.online ? 'text-success' : 'text-warning-emphasis'">
      <i :class="['bi', offline.online ? 'bi-wifi' : 'bi-wifi-off', 'me-1']"></i>
      {{ offline.online ? "May internet." : "Walang internet. Kusang ipapadala pagbalik nito." }}
      <span v-if="offline.lastPush" class="text-muted">Huling naipadala: {{ offline.lastPush.sent }} benta, {{ fmt(offline.lastPush.at) }}.</span>
    </div>
    <div v-if="offline.error" class="alert alert-danger py-2 small">{{ offline.error }}</div>
    <div v-if="!items.length && !offline.cashPending.length" class="text-center text-muted small py-3">Walang naghihintay na benta.</div>
    <ul v-if="offline.cashPending.length" class="list-group list-group-flush small mb-2">
      <li v-for="c in offline.cashPending" :key="c.day" class="list-group-item px-0">
        <div class="d-flex justify-content-between"><span class="fw-semibold"><i class="bi bi-calculator me-1"></i>Cash Count · {{ c.day }}</span><span class="text-muted">{{ fmt(c.at) }}</span></div>
        <div v-if="c.failed" class="alert alert-danger py-1 px-2 mt-1 mb-0 d-flex align-items-center gap-2">
          <span class="me-auto"><b>Hindi tinanggap:</b> {{ c.failed.message }}</span>
          <button class="btn btn-sm btn-outline-danger py-0" @click="dismissCash(c)">Alisin</button>
        </div>
        <span v-else class="badge text-bg-secondary mt-1">Naghihintay</span>
      </li>
    </ul>
    <ul v-else class="list-group list-group-flush small">
      <li v-for="it in items" :key="it.clientId" class="list-group-item px-0">
        <div class="d-flex justify-content-between">
          <span class="fw-semibold">{{ it.summary?.customerName || "Walk-in" }}</span>
          <span>{{ formatPeso(it.summary?.amountDue || 0) }}</span>
        </div>
        <div class="text-muted">{{ fmt(it.summary?.at || it.queuedAt) }} · {{ it.summary?.items }}</div>
        <div v-if="it.failed" class="alert alert-danger py-1 px-2 mt-1 mb-0 d-flex align-items-center gap-2">
          <span class="me-auto"><b>Hindi tinanggap:</b> {{ it.failed.message }}</span>
          <button class="btn btn-sm btn-outline-danger py-0" @click="dismiss(it)">Alisin</button>
        </div>
        <span v-else class="badge text-bg-secondary mt-1">Naghihintay</span>
      </li>
    </ul>
    <p class="small text-muted mt-2 mb-0">Ang server ang huling magkukuwenta (presyo sa oras ng benta). Makikita ang naipadalang benta sa Sales Record na may tatak na "Ginawa offline".</p>
    <template #footer>
      <button class="btn btn-light btn-sm" @click="open = false">Isara</button>
      <button class="btn btn-primary btn-sm" :disabled="offline.syncing || !pendingAll" @click="sendNow">
        <span v-if="offline.syncing" class="spinner-border spinner-border-sm me-1"></span>Ipadala ngayon
      </button>
    </template>
  </AppModal>
</template>
