// Web Push client helper (✅ Phase 6b) — para sa rider: bagong delivery / na-assign
import api from "./api.js";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

export const isPushSupported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
// iPhone: gumagana lang ang push kapag naka-install (Add to Home Screen) at iOS 16.4+
export const isIos = () => /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
export const isStandalone = () => window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;

// 'unsupported' | 'disabled' (walang VAPID sa server) | 'denied' | 'subscribed' | 'default'
export async function getPushStatus() {
  if (!isPushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  try {
    const { data } = await api.get("/push/public-key");
    if (!data.enabled) return "disabled";
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && (await reg.pushManager.getSubscription());
    return sub ? "subscribed" : "default";
  } catch {
    return "default";
  }
}

export async function enablePush() {
  if (!isPushSupported()) throw new Error("Hindi suportado ng browser na ito ang notifications.");
  const perm = await Notification.requestPermission();
  if (perm !== "granted") throw new Error("Hindi pinayagan ang notifications. Buksan sa settings ng browser.");
  const { data } = await api.get("/push/public-key");
  if (!data.enabled) throw new Error("Hindi pa naka-setup ang notifications sa server.");
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(data.publicKey) });
  const json = sub.toJSON();
  await api.post("/push/subscribe", { endpoint: json.endpoint, keys: json.keys });
  return "subscribed";
}

export async function disablePush() {
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && (await reg.pushManager.getSubscription());
    if (sub) {
      await api.post("/push/unsubscribe", { endpoint: sub.endpoint }).catch(() => {});
      await sub.unsubscribe();
    }
  } catch { /* ok */ }
  return "default";
}

export const sendTestPush = () => api.post("/push/test").then((r) => r.data);
