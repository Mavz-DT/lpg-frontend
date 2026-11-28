// ============================================================================
// SessionScheduler — auto-logout sa 3:00 AM PHT (kasabay ng JWT expiry).
//
// Hindi lang setTimeout ang ginagamit: natutulog ang timers kapag naka-sleep
// ang phone/laptop, kaya may 30s na check din (at sa pagbalik sa tab).
// ============================================================================

let timer = null;
let interval = null;
let onVisible = null;

export function startSessionScheduler(expiresAtIso, onExpire) {
  stopSessionScheduler();
  const expiresAt = new Date(expiresAtIso).getTime();
  if (!Number.isFinite(expiresAt)) return;

  let fired = false;
  const fire = () => {
    if (fired) return;
    fired = true;
    stopSessionScheduler();
    onExpire();
  };
  const check = () => { if (Date.now() >= expiresAt) fire(); };

  const ms = expiresAt - Date.now();
  if (ms <= 0) return fire();
  timer = setTimeout(fire, Math.min(ms, 2 ** 31 - 1));
  interval = setInterval(check, 30 * 1000);
  onVisible = () => { if (document.visibilityState === "visible") check(); };
  document.addEventListener("visibilitychange", onVisible);
}

export function stopSessionScheduler() {
  if (timer) clearTimeout(timer);
  if (interval) clearInterval(interval);
  if (onVisible) document.removeEventListener("visibilitychange", onVisible);
  timer = interval = onVisible = null;
}
