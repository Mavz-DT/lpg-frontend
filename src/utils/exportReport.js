// ============================================================================
// Export ng reports: CSV (bubuksan sa Excel) at PDF (jsPDF + autotable, lazy-load
// para hindi bumigat ang unang load ng app).
// columns: [{ key, label, type: "money" | "int" | "kg" | "text" | "pct", get?(row) }]
// ============================================================================

// Ang footer row na may __flat ay naka-key na sa c.key (hindi na dadaan sa get)
const val = (c, r) => (r.__flat || !c.get ? r[c.key] : c.get(r));
const footRows = (t) => (t ? (Array.isArray(t) ? t : [t]) : []);

const fmt = (c, v, { forPdf = false } = {}) => {
  if (v === null || v === undefined || v === "") return "";
  if (c.type === "money") {
    const s = Number(v).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return forPdf ? s : s; // walang ₱ sa PDF (hindi kaya ng default font ng jsPDF)
  }
  if (c.type === "int") return Number(v).toLocaleString("en-PH");
  if (c.type === "kg") return Number(v).toLocaleString("en-PH", { maximumFractionDigits: 1 });
  if (c.type === "pct") return `${v}%`;
  return String(v);
};

export function exportCsv(filename, columns, rows, totalRow = null) {
  const esc = (s) => {
    const t = String(s ?? "");
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  // Sa CSV: raw na numero (para makapag-compute sa Excel), hindi naka-format
  const raw = (c, r) => {
    const v = val(c, r);
    return ["money", "int", "kg"].includes(c.type) && v !== null && v !== undefined && v !== "" ? Number(v) : v;
  };
  const lines = [columns.map((c) => esc(c.label)).join(",")];
  for (const r of rows) lines.push(columns.map((c) => esc(raw(c, r))).join(","));
  for (const f of footRows(totalRow)) lines.push(columns.map((c) => esc(raw(c, f))).join(","));
  // BOM para tama ang ñ / ₱ sa Excel
  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  download(blob, `${filename}.csv`);
}

// output: "save" (download) o "blob" (ibalik ang Blob — para sa preview/testing)
export async function exportPdf({ filename, title, subtitle, businessName, columns, rows, totalRow = null, landscape = false, output = "save" }) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: landscape ? "landscape" : "portrait", unit: "pt", format: "a4" });
  const ascii = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/₱/g, "PHP ").replace(/[–—]/g, "-").replace(/[^\x20-\x7E]/g, "");
  doc.setFontSize(13);
  doc.text(ascii(businessName || ""), 40, 40);
  doc.setFontSize(11);
  doc.text(ascii(title), 40, 58);
  doc.setFontSize(9);
  doc.setTextColor(110);
  doc.text(ascii(subtitle || ""), 40, 72);
  doc.setTextColor(0);
  const right = (c) => ["money", "int", "kg", "pct"].includes(c.type);
  autoTable(doc, {
    startY: 84,
    head: [columns.map((c) => ascii(c.label))],
    body: rows.map((r) => columns.map((c) => ascii(fmt(c, val(c, r), { forPdf: true })))),
    foot: footRows(totalRow).length ? footRows(totalRow).map((f) => columns.map((c) => ascii(fmt(c, val(c, f), { forPdf: true })))) : undefined,
    styles: { fontSize: 8, cellPadding: 3 },
    headStyles: { fillColor: [13, 110, 253] },
    footStyles: { fillColor: [233, 236, 239], textColor: 20, fontStyle: "bold" },
    columnStyles: Object.fromEntries(columns.map((c, i) => [i, { halign: right(c) ? "right" : "left" }])),
    didDrawPage: () => {
      const n = doc.internal.getNumberOfPages();
      doc.setFontSize(8);
      doc.setTextColor(140);
      doc.text(`Page ${n} · ${new Date().toLocaleString("en-PH", { timeZone: "Asia/Manila" })}`, 40, doc.internal.pageSize.getHeight() - 20);
      doc.setTextColor(0);
    },
  });
  if (output === "blob") return doc.output("blob");
  doc.save(`${filename}.pdf`);
}

function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
}

export const formatCell = fmt;
export const cellValue = val;
