<script setup>
// Search box para sa mga table: may icon, × para i-clear, at Esc para burahin.
defineProps({
  placeholder: { type: String, default: "Hanapin..." },
  label: { type: String, default: "Hanapin" },
  id: { type: String, default: undefined },
});
const model = defineModel({ type: String, default: "" });
</script>

<template>
  <div class="input-group input-group-sm search-box">
    <span class="input-group-text bg-white"><i class="bi bi-search text-muted"></i></span>
    <input
      :id="id"
      v-model="model"
      type="search"
      class="form-control border-start-0"
      :placeholder="placeholder"
      :aria-label="label"
      autocomplete="off"
      @keydown.esc="model = ''"
    />
    <button v-if="model" type="button" class="btn btn-outline-secondary" aria-label="Burahin ang search" @click="model = ''">
      <i class="bi bi-x-lg"></i>
    </button>
  </div>
</template>

<style scoped>
.search-box { min-width: 180px; max-width: 320px; }
.search-box input[type="search"]::-webkit-search-cancel-button { display: none; }
</style>
