<script setup>
import { ref, onMounted } from "vue";
import { useRouter } from "vue-router";
import api, { errMsg } from "../../services/api.js";
import { formatPeso } from "../../composables/useMoney.js";

const router = useRouter();
const data = ref(null);
const tab = ref("debt");
const error = ref("");

const fmtDay = (d) => (d ? new Date(d).toLocaleDateString("en-PH", { month: "short", day: "numeric", timeZone: "Asia/Manila" }) : "—");
const dueText = (n) => (n > 0 ? `sa ${n} araw` : n === 0 ? "ngayon" : `lampas ${-n} araw`);
const tel = (n) => (n ? `tel:${n}` : null);

onMounted(async () => {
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
      <li v-if="data?.installments?.length" class="nav-item"><button class="nav-link" :class="{ active: tab === 'inst' }" @click="tab = 'inst'">
        Hulugan <span class="badge text-bg-light">{{ data.installments.length }}</span></button></li>
    </ul>

    <div class="card border-0 shadow-sm">
      <div class="card-body p-0">
        <div v-if="!data && !error" class="text-center text-muted py-5"><span class="spinner-border"></span></div>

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
