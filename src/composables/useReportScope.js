// Multi-branch: "Itong branch" o "Lahat ng branch" para sa Dashboard at Reports (ADMIN ng main lang).
// Naaalala habang bukas ang tab (sessionStorage). Ipinapadala sa API bilang ?scope=all.
import { ref, computed, watch } from "vue";
import { useAuthStore } from "../stores/auth.js";

const KEY = "lpgReportScopeAll";
const scopeAll = ref((() => { try { return sessionStorage.getItem(KEY) === "1"; } catch { return false; } })());
watch(scopeAll, (v) => { try { sessionStorage.setItem(KEY, v ? "1" : "0"); } catch { /* ok */ } });

export function useReportScope() {
  const auth = useAuthStore();
  const canScope = computed(() => !auth.impersonating && !!auth.branches?.canSwitch && (auth.branches?.list?.length || 0) > 1);
  const active = computed(() => canScope.value && scopeAll.value);
  const count = computed(() => auth.branches?.list?.length || 1);
  const mainName = computed(() => auth.branches?.list?.find((b) => b.isMain)?.businessName || auth.branches?.mainName || auth.businessName);
  // Pangalan sa itaas ng PDF at sa filename
  const label = computed(() => (active.value ? `${mainName.value} – Lahat ng branch (${count.value})` : auth.businessName));
  const fileSuffix = computed(() => (active.value ? "-lahat-ng-branch" : ""));
  return { scopeAll, canScope, active, count, label, fileSuffix };
}

// Para sa api.get params: { scope: "all" } kapag naka-"Lahat ng branch"
export const scopeParams = () => (useReportScope().active.value ? { scope: "all" } : {});
