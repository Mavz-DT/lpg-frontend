import { onMounted, onBeforeUnmount } from "vue";

// Scanner gun (USB/Bluetooth) = parang keyboard: mabilis na sunod-sunod na letra + Enter.
// Nakikinig sa buong page para hindi na kailangang buksan ang scanner modal.
// Hindi nakikialam kapag nagta-type ang user sa isang input/textarea/select.
export function useScanWedge(onScan, { enabled = () => true, minLength = 4, maxGapMs = 60 } = {}) {
  let buf = "";
  let lastAt = 0;
  const isEditable = (el) => !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

  function onKey(e) {
    if (!enabled() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (isEditable(e.target)) { buf = ""; return; }
    const now = Date.now();
    if (now - lastAt > maxGapMs) buf = "";
    lastAt = now;
    if (e.key === "Enter") {
      if (buf.length >= minLength) {
        e.preventDefault();
        onScan(buf);
      }
      buf = "";
    } else if (e.key.length === 1) {
      buf += e.key;
    }
  }
  onMounted(() => window.addEventListener("keydown", onKey));
  onBeforeUnmount(() => window.removeEventListener("keydown", onKey));
}
