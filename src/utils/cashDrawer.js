// ============================================================================
// Cash drawer na nakakabit sa thermal printer (RJ11 sa likod ng printer).
//   1) RawBT (Android): ESC/POS na "kick" — ESC p m t1 t2 (pin 2 at pin 5). Walang papel.
//   2) USB / System: hindi kayang magpadala ng raw na command ang browser, kaya nagpi-print
//      ng maliit na slip; ang PRINTER DRIVER ang nagbubukas ng drawer kapag naka-on ang
//      "Open cash drawer (before/after printing)" sa driver settings.
// Ang napiling paraan ay naka-save kada device (localStorage).
// ============================================================================
import { isAndroid, getPrinterWidth } from "./receipt.js";

const MODE_KEY = "cashDrawerMode";
export const DRAWER_MODES = { rawbt: "RawBT (Bluetooth)", system: "USB / System" };
export const getDrawerMode = () => {
  try {
    const m = localStorage.getItem(MODE_KEY);
    if (m === "rawbt" || m === "system") return m;
  } catch { /* ok */ }
  return isAndroid() ? "rawbt" : "system";
};
export const setDrawerMode = (m) => { try { localStorage.setItem(MODE_KEY, m === "rawbt" ? "rawbt" : "system"); } catch { /* ok */ } };

// ESC @ (init) + ESC p 0 25 250 (pin 2) + ESC p 1 25 250 (pin 5) — isa lang ang tatama, ligtas ang dalawa
export const DRAWER_KICK = "\x1B@" + "\x1Bp\x00\x19\xFA" + "\x1Bp\x01\x19\xFA";

export function openDrawerRawBT() {
  window.location.href = "rawbt:base64," + btoa(DRAWER_KICK);
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export function drawerSlipHtml({ reason = "", user = "", width = getPrinterWidth(), now = new Date() } = {}) {
  const mm = width === "58" ? 58 : 80;
  const when = now.toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
  return `<!doctype html><html><head><meta charset="utf-8"><title>Cash drawer</title>
<style>@page{size:${mm}mm auto;margin:0}body{width:${mm - 6}mm;margin:0 auto;padding:2mm 0;font:10px/1.3 "Courier New",monospace;text-align:center}</style>
</head><body>** CASH DRAWER **<br>${esc(when)}${user ? `<br>${esc(user)}` : ""}${reason ? `<br>${esc(reason)}` : ""}
<script>window.onload=function(){window.focus();window.print();setTimeout(function(){window.close()},500);}<\/script></body></html>`;
}
export function openDrawerSystem(opts = {}) {
  const w = window.open("", "_blank", "width=320,height=360");
  if (!w) { alert("Na-block ang popup. Payagan ang popups para sa site na ito."); return false; }
  w.document.open();
  w.document.write(drawerSlipHtml(opts));
  w.document.close();
  return true;
}
export function openCashDrawer(opts = {}, mode = getDrawerMode()) {
  if (mode === "rawbt") { openDrawerRawBT(); return true; }
  return openDrawerSystem(opts);
}
