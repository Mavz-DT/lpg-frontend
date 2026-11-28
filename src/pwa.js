import { registerSW } from "virtual:pwa-register";
import { ref } from "vue";

// ===== Update prompt (gaya ng Laundry): may bagong deploy → "May bagong bersyon" =====
export const needRefresh = ref(false);
let updateSW = null;
export const updateApp = () => (updateSW ? updateSW(true) : window.location.reload());
export const dismissUpdate = () => { needRefresh.value = false; };

updateSW = registerSW({
  onNeedRefresh() { needRefresh.value = true; },
  onRegisterError(e) { console.warn("[pwa] SW registration failed:", e?.message); },
});

// ===== Install prompt (Add to Home Screen) =====
export const canInstall = ref(false);
let deferredPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  canInstall.value = true;
});
window.addEventListener("appinstalled", () => {
  canInstall.value = false;
  deferredPrompt = null;
});
export async function promptInstall() {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  canInstall.value = false;
}

// ===== 3 AM refresh: linisin ang cache + SW para sariwa ang code sa bagong araw =====
export async function clearAppCaches() {
  try {
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
    if ("serviceWorker" in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch { /* ok lang */ }
}
