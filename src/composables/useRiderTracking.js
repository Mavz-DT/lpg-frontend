import { ref, onMounted, onBeforeUnmount } from "vue";
import api from "../services/api.js";
import { useAuthStore } from "../stores/auth.js";

// ============================================================================
// Driver Locator — panig ng rider (gaya ng WRS, pero tipid):
//   • Kada 60s: tinatanong ang server kung may delivery na naka-OUT (walang GPS).
//   • Kapag meron: bubuksan ang GPS at magpi-ping kada ~30s.
//   • Kapag wala na (o tapos na ang delivery): sarado ang GPS at hihinto ang ping.
// ============================================================================

const CHECK_MS = 60_000;

export function useRiderTracking() {
  const auth = useAuthStore();
  const active = ref(false);   // kasalukuyang nagbabahagi ng lokasyon
  const denied = ref(false);   // tinanggihan ang location permission
  let checkTimer = null, pingTimer = null, watchId = null, last = null, intervalMs = 30_000;

  const enabled = () => auth.isRider && !!auth.user?.settings?.enableDelivery && "geolocation" in navigator;

  async function send() {
    if (!last) return;
    try {
      const r = (await api.post("/rider-location", last)).data;
      if (r.track === false) stop();
    } catch { /* offline — susubok ulit */ }
  }
  function start(sec) {
    intervalMs = Math.max(20, sec || 30) * 1000;
    if (active.value) return;
    active.value = true;
    watchId = navigator.geolocation.watchPosition(
      (p) => {
        const first = !last;
        last = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy };
        denied.value = false;
        if (first) send();
      },
      (err) => { if (err.code === 1) { denied.value = true; stop(); } },
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 30_000 }
    );
    pingTimer = setInterval(send, intervalMs);
  }
  function stop() {
    active.value = false;
    if (watchId != null) navigator.geolocation.clearWatch(watchId);
    if (pingTimer) clearInterval(pingTimer);
    watchId = null; pingTimer = null; last = null;
  }
  async function check() {
    if (!enabled() || !auth.isAuthenticated) { stop(); return; }
    try {
      const s = (await api.get("/rider-location/me")).data;
      if (s.track && !denied.value) start(s.intervalSec); else if (!s.track) stop();
    } catch { /* hindi kritikal */ }
  }

  onMounted(() => {
    if (!auth.isRider) return;
    check();
    checkTimer = setInterval(check, CHECK_MS);
    window.addEventListener("lpg:deliveries-changed", check);
  });
  onBeforeUnmount(() => {
    if (checkTimer) clearInterval(checkTimer);
    window.removeEventListener("lpg:deliveries-changed", check);
    stop();
  });

  return { active, denied, check };
}
