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
// ===== Manual na install (walang beforeinstallprompt): iPhone/iPad at Safari sa Mac =====
// "ios"        — iPhone/iPad (lahat ng browser doon ay WebKit; Safari ang pinaka-maaasahan)
// "mac-safari" — Safari sa Mac (Sonoma / Safari 17+: File → Add to Dock)
// null         — iba (Chromium ay may sariling prompt; Firefox ay walang install)
export function detectManualInstall(nav = navigator, standalone = isStandalone()) {
  if (standalone) return null;
  const ua = nav.userAgent || "";
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1); // iPadOS = "Mac" na may touch
  if (isIOS) return "ios";
  const isMac = /Macintosh/.test(ua);
  const isSafari = /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|OPR|Firefox|FxiOS/.test(ua);
  return isMac && isSafari ? "mac-safari" : null;
}
function isStandalone() {
  try { return window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch { return false; }
}
// Ang browser sa iPhone (para masabihan kung hindi Safari)
export const iosBrowser = () => {
  const ua = navigator.userAgent || "";
  return /CriOS/.test(ua) ? "Chrome" : /FxiOS/.test(ua) ? "Firefox" : /EdgiOS/.test(ua) ? "Edge" : "Safari";
};
export const manualInstall = ref(detectManualInstall());
export const installGuideOpen = ref(false);

// Ang Install button: native prompt kung meron, kung wala ay ang gabay (iOS / Safari)
export function onInstallClick() {
  if (deferredPrompt) return promptInstall();
  if (manualInstall.value) installGuideOpen.value = true;
}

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
