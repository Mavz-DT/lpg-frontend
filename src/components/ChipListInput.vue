<script setup>
import { ref } from "vue";

// Listahan ng text chips (brands / sizes) na may add at remove
const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  placeholder: { type: String, default: "Idagdag…" },
  maxLength: { type: Number, default: 40 },
});
const emit = defineEmits(["update:modelValue"]);
const draft = ref("");

function add() {
  const v = draft.value.trim().replace(/\s+/g, " ");
  if (!v) return;
  if (!props.modelValue.some((x) => x.toLowerCase() === v.toLowerCase())) {
    emit("update:modelValue", [...props.modelValue, v]);
  }
  draft.value = "";
}
function remove(i) {
  emit("update:modelValue", props.modelValue.filter((_, idx) => idx !== i));
}
</script>

<template>
  <div>
    <div class="d-flex flex-wrap gap-2 mb-2">
      <span v-for="(item, i) in modelValue" :key="item"
        class="badge rounded-pill text-bg-light border d-inline-flex align-items-center gap-1 py-2 px-3">
        {{ item }}
        <button type="button" class="btn-close" style="font-size: 0.55rem;" :aria-label="`Tanggalin ${item}`"
          @click="remove(i)"></button>
      </span>
      <span v-if="!modelValue.length" class="small text-muted">Wala pa.</span>
    </div>
    <div class="input-group input-group-sm" style="max-width: 360px;">
      <input v-model="draft" type="text" class="form-control" :placeholder="placeholder" :maxlength="maxLength"
        @keydown.enter.prevent="add" />
      <button type="button" class="btn btn-outline-primary" @click="add"><i class="bi bi-plus-lg"></i> Add</button>
    </div>
  </div>
</template>
