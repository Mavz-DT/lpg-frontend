<script setup>
import { ref, computed, onMounted } from "vue";
import { useRouter, useRoute } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { formatPeso } from "../../composables/useMoney.js";
import { useAuthStore } from "../../stores/auth.js";
import { DUE_STATUS, fmtDueDay, dueWhen } from "../../utils/utangDue.js";
import { isPushSupported, getPushStatus, enablePush, isIos, isStandalone } from "../../services/push.js";

const router = useRouter();
const route = useRoute();
const auth = useAuthStore();
const data = ref(null);
const tab = ref(["debt", "due", "inst", "utang"].includes(route.query.tab) ? route.query.tab : "debt");

// ===== Due ng utang =====
const udue = ref(null);
const showAllDue = ref(false);
const dueList = computed(() => (udue.value?.items || []).filter((i) => showAllDue.value || i.status !== "UPCOMING" || i.daysLeft <= udue.value.within));
const pushStatus = ref("");
const pushMsg = ref("");
async function turnOnPush() {
  pushMsg.value = "";
  try {
    pushStatus.value = await enablePush();
    pushMsg.value = pushStatus.value === "subscribed" ? "Naka-on na. Makakatanggap ka ng paalala tuwing umaga kapag may overdue o due ngayon." : "";
  } catch (e) { pushMsg.value = errMsg(e, "Hindi ma-on ang notifications."); }
}
const error = ref("");

const fmtDay = (d) => (d ? new Date(d).toLocaleDateString("en-PH", { month: "short", day: "numeric", timeZone: "Asia/Manila" }) : "—");
const dueText = (n) => (n > 0 ? `sa ${n} araw` : n === 0 ? "ngayon" : `lampas ${-n} araw`);
const tel = (n) => (n ? `tel:${n}` : null);

onMounted(async () => {
  api.get("/customers/utang-due", { params: { within: 7 } }).then((r) => { udue.value = r.data; }).catch(() => {});
  if (auth.isAdmin && isPushSupported()) getPushStatus().then((s) => { pushStatus.value = s; }).catch(() => {});
  try { data.value = (await api.get("/customers/follow-up")).data; } catch (e) { error.value = errMsg(e); }
});
</script>

<template>
  <div>
    <div class="mb-3">
      <h5 class="fw-bold mb-0"><i class="bi bi-telephone-outbound me-2 text-primary"></i>Follow-up</h5>
      <small class="text-muted">Sino ang sisingilin, at sino ang malapit nang umorder ulit</small>
    </div>
    <div v-if="error" class="alert alert-danger py-2 small">{{ error }}</div>

    <ul class="nav nav-pills small mb-2">
      <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'debt' }" @click="tab = 'debt'">
        May utang <span v-if="data" class="badge text-bg-light">{{ data.debt.length }}</span></button></li>
      <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'due' }" @click="tab = 'due'">
        Malapit nang umorder <span v-if="data" class="badge text-bg-light">{{ data.dueSoon.length }}</span></button></li>
      <li class="nav-item"><button class="nav-link" :class="{ active: tab === 'utang' }" @click="tab = 'utang'">
        Due ng utang <span v-if="udue" class="badge" :class="udue.summary.overdueCount ? 'text-bg-danger' : 'text-bg-light'">{{ udue.summary.overdueCount + udue.summary.todayCount + udue.summary.soonCount }}</span></button></li>
      <li v-if="data?.installments?.length" class="nav-item"><button class="nav-link" :class="{ active: tab === 'inst' }" @click="tab = 'inst'">
        Hulugan <span class="badge text-bg-light">{{ data.installments.length }}</span></button></li>
    </ul>

    <div class="card border-0 shadow-sm">
      <div class="card-body p-0">
        <div v-if="!data && !error && tab !== 'utang'" class="text-center text-muted py-5"><span class="spinner-border"></span></div>

        <template v-else-if="data && tab === 'debt'">
          <div v-if="!data.debt.length" class="text-center text-muted py-5 small">Walang may utang. 🎉</div>
          <div v-else class="table-responsive">
            <table class="table table-hover align-middle mb-0 small">
              <thead class="table-light"><tr><th>Customer</th><th class="text-end">Utang</th><th>Huling benta</th><th>Huling bayad</th><th></th></tr></thead>
              <tbody>
                <tr v-for="c in data.debt" :key="c._id" role="button" @click="router.push(`/customers/${c._id}`)">
                  <td><div class="fw-semibold">{{ c.name }}</div><div class="text-muted" style="font-size: 0.7rem;">{{ c.contactNumber }}</div></td>
                  <td class="text-end fw-bold text-danger">{{ formatPeso(c.balance) }}</td>
                  <td class="text-nowrap">{{ fmtDay(c.lastSaleAt) }} <span v-if="c.daysSinceSale !== null" class="text-muted">({{ c.daysSinceSale }}d)</span></td>
                  <td class="text-nowrap">{{ fmtDay(c.lastPaymentAt) }}</td>
                  <td class="text-end"><a v-if="tel(c.contactNumber)" :href="tel(c.contactNumber)" class="btn btn-sm btn-outline-success" @click.stop><i class="bi bi-telephone"></i></a></td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <template v-else-if="tab === 'utang'">
          <div v-if="udue" class="d-flex flex-wrap gap-2 align-items-center p-2 border-bottom small">
            <span class="badge text-bg-danger">Overdue: {{ udue.summary.overdueCount }} · {{ formatPeso(udue.summary.overdueAmount) }}</span>
            <span class="badge text-bg-warning">Due ngayon: {{ udue.summary.todayCount }} · {{ formatPeso(udue.summary.todayAmount) }}</span>
            <span class="badge text-bg-light border">Sa loob ng 7 araw: {{ udue.summary.soonCount }} · {{ formatPeso(udue.summary.soonAmount) }}</span>
            <div class="form-check form-switch ms-auto mb-0">
              <input id="showAllDue" v-model="showAllDue" class="form-check-input" type="checkbox" role="switch" />
              <label class="form-check-label" for="showAllDue">Ipakita lahat</label>
            </div>
          </div>
          <div v-if="auth.isAdmin && pushStatus && pushStatus !== 'subscribed'" class="px-2 py-2 border-bottom small bg-light-subtle">
            <template v-if="pushStatus === 'default'">
              <i class="bi bi-bell me-1"></i>Gusto mo ng paalala sa phone tuwing umaga (8 AM) kapag may overdue o due ngayon?
              <button type="button" class="btn btn-sm btn-outline-primary ms-1 py-0" @click="turnOnPush">I-on ang notifications</button>
              <div v-if="isIos() && !isStandalone()" class="text-muted mt-1">Sa iPhone: i-install muna ang app (Share → Add to Home Screen) at doon buksan.</div>
            </template>
            <span v-else-if="pushStatus === 'denied'" class="text-muted"><i class="bi bi-bell-slash me-1"></i>Naka-block ang notifications sa browser na ito. Buksan sa settings ng browser para payagan.</span>
            <span v-else-if="pushStatus === 'disabled'" class="text-muted"><i class="bi bi-bell-slash me-1"></i>Hindi pa naka-setup ang notifications sa server.</span>
          </div>
          <div v-if="pushMsg" class="px-2 py-1 small text-success border-bottom">{{ pushMsg }}</div>
          <div v-if="!udue" class="text-center text-muted py-5"><span class="spinner-border"></span></div>
          <div v-else-if="!dueList.length" class="text-center text-muted py-5 small">
            Walang utang na overdue o malapit na ang due. Ang due dates ay inilalagay sa Daily Sales kapag Utang, o Split na may kulang.
          </div>
          <div v-else class="table-responsive">
            <table class="table table-hover align-middle mb-0 small">
              <thead class="table-light"><tr><th>Customer</th><th>Due date</th><th>Benta</th><th class="text-end">Natitira</th><th></th></tr></thead>
              <tbody>
                <tr v-for="i in dueList" :key="`${i.sale}-${i.index}`" role="button" @click="router.push(`/customers/${i.customer}`)">
                  <td><div class="fw-semibold">{{ i.customerName }}</div><div class="text-muted" style="font-size: 0.7rem;">{{ i.contactNumber }}</div></td>
                  <td class="text-nowrap">{{ fmtDueDay(i.dueDay) }} <span class="badge" :class="DUE_STATUS[i.status].cls">{{ i.status === "UPCOMING" ? dueWhen(i) : DUE_STATUS[i.status].label }}</span>
                    <div v-if="i.status === 'OVERDUE'" class="text-danger" style="font-size: 0.7rem;">{{ dueWhen(i) }}</div></td>
                  <td class="text-nowrap">#{{ String(i.saleNo).padStart(6, "0") }} <span class="text-muted">({{ i.index }}/{{ i.count }})</span></td>
                  <td class="text-end fw-bold" :class="i.status === 'OVERDUE' ? 'text-danger' : ''">{{ formatPeso(i.remaining) }}<div v-if="i.paid > 0" class="text-muted fw-normal" style="font-size: 0.7rem;">bayad {{ formatPeso(i.paid) }} / {{ formatPeso(i.amount) }}</div></td>
                  <td class="text-end"><a v-if="tel(i.contactNumber)" :href="tel(i.contactNumber)" class="btn btn-sm btn-outline-success" @click.stop><i class="bi bi-telephone"></i></a></td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <template v-else-if="data && tab === 'inst'">
          <div class="table-responsive">
            <table class="table table-hover align-middle mb-0 small">
              <thead class="table-light"><tr><th>Customer</th><th>Tangke</th><th>Susunod na hulog</th><th class="text-end">Overdue</th><th class="text-end">Balanse</th></tr></thead>
              <tbody>
                <tr v-for="h in data.installments" :key="h._id" role="button" @click="router.push(`/customers/${h.customer}`)">
                  <td class="fw-semibold">{{ h.customerName }} <span class="text-muted fw-normal">#{{ h.planNo }}</span></td>
                  <td>{{ h.brand }} {{ h.size }}</td>
                  <td class="text-nowrap"><span v-if="h.next">{{ formatPeso(h.next.left) }} · <span class="badge" :class="h.flag === 'OVERDUE' ? 'text-bg-danger' : 'text-bg-warning'">{{ dueText(h.next.daysLeft) }}</span></span></td>
                  <td class="text-end" :class="h.overdue ? 'text-danger fw-semibold' : 'text-muted'">{{ h.overdue ? formatPeso(h.overdue) : "—" }}</td>
                  <td class="text-end">{{ formatPeso(h.balance) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>

        <template v-else-if="data && tab === 'due'">
          <div v-if="!data.dueSoon.length" class="text-center text-muted py-5 small">
            Wala pa. Lumalabas dito ang customer na inaasahang oorder na (base sa huling 3 order).
            Tingnan ang lahat sa <router-link to="/tracking">Customer Tracking</router-link>.
          </div>
          <div v-else class="table-responsive">
            <table class="table table-hover align-middle mb-0 small">
              <thead class="table-light"><tr><th>Customer</th><th>Kada</th><th>Huling order</th><th>Inaasahan</th><th class="text-end">Utang</th><th></th></tr></thead>
              <tbody>
                <tr v-for="c in data.dueSoon" :key="c._id" role="button" @click="router.push(`/customers/${c._id}`)">
                  <td><div class="fw-semibold">{{ c.name }} <span v-if="c.customerType" class="badge text-bg-light border fw-normal">{{ c.customerType }}</span></div><div class="text-muted" style="font-size: 0.7rem;">{{ c.contactNumber }}</div></td>
                  <td class="text-nowrap">~{{ c.avgDays }} araw</td>
                  <td class="text-nowrap">{{ fmtDay(c.lastSaleAt) }}</td>
                  <td class="text-nowrap"><span class="badge" :class="c.daysLeft < 0 ? 'text-bg-danger' : 'text-bg-warning'">{{ dueText(c.daysLeft) }}</span></td>
                  <td class="text-end" :class="c.balance > 0 ? 'text-danger' : 'text-muted'">{{ formatPeso(c.balance) }}</td>
                  <td class="text-end"><a v-if="tel(c.contactNumber)" :href="tel(c.contactNumber)" class="btn btn-sm btn-outline-success" @click.stop><i class="bi bi-telephone"></i></a></td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>
