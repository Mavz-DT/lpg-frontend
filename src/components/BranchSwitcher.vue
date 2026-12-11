<script setup>
// Multi-branch: pang-lipat ng branch (ADMIN ng main), o tatak na "Branch ng …" para sa iba.
import { ref, computed } from "vue";
import { useAuthStore } from "../stores/auth.js";
import { errMsg } from "../services/api.js";

const auth = useAuthStore();
const b = computed(() => auth.branches);
const busy = ref(false);
const error = ref("");

async function onChange(e) {
  const id = e.target.value;
  if (!id || id === b.value.current) return;
  busy.value = true;
  error.value = "";
  try {
    await auth.switchBranch(id);
    window.location.href = "/dashboard"; // bagong data ng branch (walang naiwang lumang page state)
  } catch (err) {
    error.value = errMsg(err, "Hindi makalipat.");
    e.target.value = b.value.current;
    busy.value = false;
  }
}
</script>

<template>
  <div v-if="b && !auth.impersonating" class="px-3 py-2 border-bottom border-primary-subtle">
    <template v-if="b.canSwitch && b.list.length > 1">
      <label class="small opacity-75 d-block mb-1" for="branchSel"><i class="bi bi-diagram-3 me-1"></i>Branch</label>
      <select id="branchSel" class="form-select form-select-sm" :value="b.current" :disabled="busy" @change="onChange">
        <option v-for="x in b.list" :key="x.id" :value="x.id">{{ x.isMain ? "★ " : "" }}{{ x.businessName }}{{ x.inTrial ? " (trial)" : "" }}</option>
      </select>
      <div v-if="error" class="small text-warning mt-1">{{ error }}</div>
    </template>
    <div v-else-if="b.isBranch" class="small"><i class="bi bi-diagram-3 me-1"></i>Branch ng <b>{{ b.mainName }}</b></div>
  </div>
</template>
