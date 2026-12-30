<script setup>
import { computed } from "vue";
import { useAuthStore } from "../stores/auth.js";

// Pangalan, address at contact sa itaas ng resibo. info = pang-preview sa Settings (hindi pa naka-save)
const props = defineProps({ info: { type: Object, default: null } });
const auth = useAuthStore();
const h = computed(() => props.info || auth.receiptInfo);
</script>

<template>
  <div class="text-center text-break">
    <div class="fw-bold">{{ h.businessName }}</div>
    <div v-if="h.address" class="small">{{ h.address }}</div>
    <div v-if="h.contactNumber" class="small">{{ h.contactNumber }}</div>
  </div>
</template>
