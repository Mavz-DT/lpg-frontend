<script setup>
import { ref, computed } from "vue";
import AppModal from "./AppModal.vue";
import CashDrawerButton from "./CashDrawerButton.vue";
import GiveawayModal from "./GiveawayModal.vue";
import ReceiptHeader from "./ReceiptHeader.vue";
import { useAuthStore } from "../stores/auth.js";
import {
  receiptRows, totalRows, payParts, dueReceiptRows, saleNoLabel, PAY_LABEL, isAndroid,
  getPrinterWidth, setPrinterWidth, printViaRawBT, printViaSystem,
} from "../utils/receipt.js";

const props = defineProps({
  sale: { type: Object, required: true },
  canVoid: { type: Boolean, default: false },
  primaryLabel: { type: String, default: "" }, // hal. "Bagong Benta"
});
const emit = defineEmits(["close", "void", "primary", "edit"]);

const auth = useAuthStore();
const width = ref(getPrinterWidth());
const android = isAndroid();
const rows = computed(() => receiptRows(props.sale));
const totals = computed(() => totalRows(props.sale));
const dueList = computed(() => dueReceiptRows(props.sale));
// May cash na papasok/lalabas sa kaha → naka-highlight ang drawer button
const cashy = computed(() => props.sale.status === "ACTIVE" && (props.sale.cashRefund > 0 || payParts(props.sale).some((p) => p.method === "CASH" && p.amount > 0)));
const when = computed(() =>
  new Date(props.sale.saleDate).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" })
);

// Giveaway kasabay ng benta (Settings → Giveaways; may customer lang)
const customerId = computed(() => (props.sale.customer && typeof props.sale.customer === "object" ? props.sale.customer._id : props.sale.customer) || "");
const canGive = computed(() => !!auth.settings.enableGiveaways && !!customerId.value && props.sale.status === "ACTIVE" && !props.sale.offline);
const giveOpen = ref(false);
const givenNow = ref([]);
function onGiven(g) { giveOpen.value = false; givenNow.value.push(`${g.itemName}${g.qty > 1 ? ` ×${g.qty}` : ""}`); }

function setWidth(w) { width.value = w; setPrinterWidth(w); }
const printRawBT = () => printViaRawBT(props.sale, auth.receiptInfo, width.value);
const printUsb = () => printViaSystem(props.sale, auth.receiptInfo, width.value);
</script>

<template>
  <AppModal :title="`Benta ${saleNoLabel(sale.saleNo)}`" icon="bi-receipt" @close="emit('close')">
    <div class="receipt mx-auto">
      <div class="text-center">
        <ReceiptHeader />
        <div v-if="sale.status === 'VOIDED'" class="badge text-bg-danger my-1">VOIDED</div>
      </div>
      <div class="d-flex justify-content-between small text-muted mt-1">
        <span>{{ when }}</span><span>{{ sale.createdByName }}</span>
      </div>
      <div class="small mb-1"><i class="bi bi-person me-1"></i>{{ sale.customerName }}</div>
      <hr class="my-1">
      <div v-for="(r, i) in rows" :key="i" class="d-flex justify-content-between" :class="r.sub ? 'small text-muted' : 'small'">
        <span>{{ r.left }}</span><span class="text-nowrap ms-2">{{ r.right }}</span>
      </div>
      <hr class="my-1">
      <div v-for="([l, r, b], i) in totals" :key="'t' + i" class="d-flex justify-content-between small" :class="{ 'fw-bold': b }">
        <span>{{ l }}</span><span class="text-nowrap ms-2">{{ r }}</span>
      </div>
      <template v-if="dueList.length">
        <hr class="my-1">
        <div class="small fw-semibold"><i class="bi bi-calendar2-week me-1"></i>Due dates ng utang</div>
        <div v-for="([l, r], i) in dueList" :key="'d' + i" class="d-flex justify-content-between small">
          <span>{{ l }}</span><span class="text-nowrap ms-2">{{ r }}</span>
        </div>
      </template>
      <div class="mt-2 small">
        <span class="badge" :class="sale.paymentStatus === 'PAID' ? 'text-bg-success' : 'text-bg-warning'">{{ PAY_LABEL[sale.paymentStatus] }}</span>
        <span v-if="sale.offline && !sale.saleNo" class="badge text-bg-secondary ms-1" title="Naka-save sa device; ipapadala pagbalik ng internet"><i class="bi bi-wifi-off me-1"></i>Offline — ipapadala pa</span>
        <span v-else-if="sale.offline" class="badge text-bg-light border ms-1"><i class="bi bi-wifi-off me-1"></i>Ginawa offline</span>
        <span v-if="sale.stockCorrected" class="badge text-bg-warning ms-1">Nabenta nang kulang ang stock</span>
        <span v-if="sale.backdated" class="badge text-bg-warning ms-1" :title="sale.encodedAt ? `In-encode noong ${new Date(sale.encodedAt).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Manila' })}` : ''"><i class="bi bi-calendar-event me-1"></i>Backdated</span>
        <span v-if="sale.lines.some((l) => l.priceOverridden && !(l.customerDiscount > 0))" class="badge text-bg-light border ms-1">May binagong presyo</span>
      </div>
      <div v-if="sale.replacesNo" class="alert alert-info py-1 px-2 small mt-2 mb-0">
        <i class="bi bi-pencil-square me-1"></i>Kapalit ng benta <strong>{{ saleNoLabel(sale.replacesNo) }}</strong> (na-edit)<template v-if="sale.editReason">: {{ sale.editReason }}</template>
      </div>
      <div v-if="sale.status === 'VOIDED' && sale.replacedByNo" class="alert alert-secondary py-1 px-2 small mt-2 mb-0">
        <i class="bi bi-arrow-right-circle me-1"></i>Na-edit ni <strong>{{ sale.voidedByName }}</strong> — pinalitan ng <strong>{{ saleNoLabel(sale.replacedByNo) }}</strong>.
        {{ sale.voidReason.replace(/^Na-edit \(pinalitan ng #\d+\): /, "Dahilan: ") }}
      </div>
      <div v-else-if="sale.status === 'VOIDED'" class="alert alert-danger py-1 px-2 small mt-2 mb-0">
        Na-void ni <strong>{{ sale.voidedByName }}</strong>: {{ sale.voidReason }}
      </div>
    </div>

    <div class="d-flex align-items-center gap-2 mt-3 small">
      <span class="text-muted">Lapad ng papel:</span>
      <div class="btn-group btn-group-sm">
        <button class="btn" :class="width === '58' ? 'btn-secondary' : 'btn-outline-secondary'" @click="setWidth('58')">58mm</button>
        <button class="btn" :class="width === '80' ? 'btn-secondary' : 'btn-outline-secondary'" @click="setWidth('80')">80mm</button>
      </div>
    </div>

    <template #footer>
      <div class="me-auto d-flex flex-wrap gap-2">
        <button v-if="canVoid && sale.status === 'ACTIVE' && !sale.delivery?.isDelivery && sale.saleNo" class="btn btn-outline-primary btn-sm" @click="emit('edit', sale)">
          <i class="bi bi-pencil-square me-1"></i>I-edit
        </button>
        <button v-if="canVoid && sale.status === 'ACTIVE'" class="btn btn-outline-danger btn-sm" @click="emit('void', sale)">
          <i class="bi bi-x-octagon me-1"></i>Void
        </button>
        <button v-if="canGive" class="btn btn-outline-success btn-sm" @click="giveOpen = true"><i class="bi bi-gift me-1"></i>+ Giveaway</button>
        <CashDrawerButton up :reason="`Benta ${saleNoLabel(sale.saleNo)}`" :btn-class="cashy ? 'btn-dark' : 'btn-outline-dark'" />
      </div>
      <button class="btn btn-outline-primary btn-sm" :class="{ 'order-first': android }" @click="printRawBT">
        <i class="bi bi-bluetooth me-1"></i>RawBT
      </button>
      <button class="btn btn-outline-primary btn-sm" @click="printUsb"><i class="bi bi-printer me-1"></i>USB / System</button>
      <button v-if="primaryLabel" class="btn btn-primary btn-sm fw-semibold" @click="emit('primary')">{{ primaryLabel }}</button>
    </template>
    <div v-if="givenNow.length" class="alert alert-success py-1 px-2 small mt-2 mb-0"><i class="bi bi-gift me-1"></i>Naibigay: {{ givenNow.join(", ") }}</div>
  </AppModal>
  <GiveawayModal v-if="giveOpen" :customer-id="String(customerId)" :customer-name="sale.customerName" :sale-id="sale._id" :sale-no="sale.saleNo" @close="giveOpen = false" @done="onGiven" />
</template>

<style scoped>
.receipt { max-width: 340px; font-family: "Courier New", monospace; }
</style>
