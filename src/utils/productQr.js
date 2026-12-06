// QR code ng produkto (Settings → "QR code ng produkto", OFF by default).
// Ang laman ng QR ay link: <app>/scan?code=ACC-0007
//   - phone camera (labas ng app) → bubuksan ang app sa produkto
//   - scanner sa loob ng app / scanner gun → kinukuha lang ang code
// Puwede ring i-scan ang factory barcode (EAN/UPC) kapag naka-set sa produkto.

export const qrPayload = (p) => `${window.location.origin}/scan?code=${encodeURIComponent(p.code)}`;

// Text na galing sa scanner → code/barcode. Link ng app → ang "code" sa query; kung hindi, ang text mismo.
export function parseScan(text) {
  const raw = String(text ?? "").trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      const c = u.searchParams.get("code");
      if (c) return c.trim();
    } catch { /* hindi valid na link → gamitin ang text */ }
  }
  return raw;
}

// Hanapin ang produkto: code muna (case-insensitive), saka barcode (eksakto)
export function findByScan(products, text) {
  const key = parseScan(text);
  if (!key) return null;
  const up = key.toUpperCase();
  return products.find((p) => p.code && p.code.toUpperCase() === up)
    || products.find((p) => p.barcode && p.barcode === key)
    || null;
}

export async function qrDataUrl(text, width = 320) {
  const QR = (await import("qrcode")).default;
  return QR.toDataURL(text, { width, margin: 1, errorCorrectionLevel: "M" });
}

const peso = (n) => `P${Number(n || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// A4 na label sheet: 3 × 8 (≈ 70 × 37 mm, karaniwang 24-label sticker paper).
// copies = ilang label kada produkto.
export async function printLabels(products, { withPrice = true, copies = 1, fileName = "product-qr-labels.pdf" } = {}) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const COLS = 3, ROWS = 8, W = 70, H = 37.125, QR = 28;
  const items = products.flatMap((p) => Array.from({ length: Math.max(1, copies) }, () => p));
  for (let i = 0; i < items.length; i++) {
    const slot = i % (COLS * ROWS);
    if (i && slot === 0) doc.addPage();
    const p = items[i];
    const x = (slot % COLS) * W, y = Math.floor(slot / COLS) * H;
    doc.setDrawColor(220);
    doc.rect(x + 1, y + 1, W - 2, H - 2);
    doc.addImage(await qrDataUrl(qrPayload(p), 300), "PNG", x + 3, y + (H - QR) / 2, QR, QR);
    const tx = x + QR + 5, tw = W - QR - 8;
    doc.setFont("helvetica", "bold").setFontSize(10);
    doc.text(doc.splitTextToSize(p.brand, tw).slice(0, 2), tx, y + 9);
    doc.setFont("helvetica", "normal").setFontSize(8.5);
    doc.text(doc.splitTextToSize(p.size, tw).slice(0, 1), tx, y + 18);
    if (withPrice) { doc.setFont("helvetica", "bold").setFontSize(11); doc.text(peso(p.refillPrice), tx, y + 25); }
    doc.setFont("courier", "normal").setFontSize(8);
    doc.text(p.code, tx, y + 32);
  }
  doc.save(fileName);
}
