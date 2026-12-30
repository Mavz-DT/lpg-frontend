// ============================================================================
// Resibo — dalawang paraan (gaya ng Laundry):
//   1) RawBT (Android): ESC/POS via Bluetooth thermal printer (RawBT app)
//   2) USB / System: HTML + window.print() (naka-install na printer driver)
// Ang lapad (58mm / 80mm) ay naka-save kada device (localStorage).
// ============================================================================

export const LINE_LABEL = { REFILL: "Refill", SWAP: "Swap", NEW_SET: "New Set", BORROW: "Borrow", RETURN: "Return", ACCESSORY: "Accessory", INSTALLMENT: "Hulugan" };
export const PAY_LABEL = { PAID: "Bayad", CREDIT: "Utang", PARTIAL: "Partial", COD: "COD" };

const PREF_KEY = "printerWidth";
export const getPrinterWidth = () => {
  try { return localStorage.getItem(PREF_KEY) === "58" ? "58" : "80"; } catch { return "80"; }
};
export const setPrinterWidth = (w) => {
  try { localStorage.setItem(PREF_KEY, w === "58" ? "58" : "80"); } catch { /* ok */ }
};

export const isAndroid = () => /Android/i.test(navigator.userAgent || "");

const money = (n) => Number(n || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const when = (d) =>
  new Date(d).toLocaleString("en-PH", { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });
// Offline na benta: wala pang numero hanggang maipadala sa server
export const saleNoLabel = (n) => (n ? `#${String(n).padStart(6, "0")}` : "OFFLINE");

// Mga row ng resibo (iisang pinagkukunan para sa ESC/POS at HTML)
export function receiptRows(sale) {
  const rows = [];
  for (const l of sale.lines) {
    // Accessory: pangalan lang ng item (hal. "Hose 1.5m")
    const name = l.lineType === "ACCESSORY" ? `${l.brand} ${l.size}` : `${LINE_LABEL[l.lineType]} ${l.brand} ${l.size}`;
    if (l.lineType === "RETURN") {
      rows.push({ left: `${name} x${l.qty}`, right: "" });
      rows.push({ left: `  Refund deposit (${l.returnCondition === "FULL" ? "full" : "empty"})`, right: `-${money(l.refundTotal)}`, sub: true });
      continue;
    }
    rows.push({ left: `${name} x${l.qty}`, right: money(l.lineTotal) });
    if (l.qty > 1) rows.push({ left: `  @ ${money(l.unitPrice)}`, right: "", sub: true });
    if (l.lineType === "SWAP" && l.emptyBrand && l.emptyBrand !== l.brand) {
      rows.push({ left: `  Empty: ${l.emptyBrand} ${l.size}`, right: "", sub: true });
      if (l.swapFeeTotal) rows.push({ left: "  Swap fee", right: money(l.swapFeeTotal), sub: true });
    }
    if (l.lineType === "INSTALLMENT" && l.installment) {
      const i = l.installment;
      if (i.downpayment) rows.push({ left: "  Downpayment ng tangke", right: money(i.downpayment), sub: true });
      rows.push({ left: `  Hulugan #${i.planNo}: tangke ${money(i.totalPrice)}`, right: "", sub: true });
      rows.push({ left: `  Hulog: ${money(i.monthly)} x ${i.months} buwan`, right: "", sub: true });
    }
    if (l.lineType === "BORROW") rows.push({ left: l.depositTotal ? "  Deposit (refundable)" : "  Pahiram (walang deposit)", right: l.depositTotal ? money(l.depositTotal) : "", sub: true });
  }
  return rows;
}

// Ibinayad kada paraan. Split payment = higit sa isa.
export const METHOD_LABEL = { CASH: "Cash", GCASH: "GCash", BANK: "Bank" };
export const payParts = (sale) =>
  sale.splitPayments?.length ? sale.splitPayments : [{ method: sale.paymentMethod || "CASH", amount: sale.amountPaid || 0, refNo: sale.paymentRefNo || "" }];
// Buod para sa mga table, hal. "Cash ₱50.00 + GCash ₱50.00" o "Cash ₱50.00 + Utang ₱50.00" ("" kapag hindi hati)
export const splitSummary = (sale) => {
  if (!sale.splitPayments?.length && sale.paymentStatus !== "PARTIAL") return "";
  const parts = payParts(sale).map((p) => `${METHOD_LABEL[p.method]} ₱${money(p.amount)}`);
  if (sale.balanceDue > 0) parts.push(`Utang ₱${money(sale.balanceDue)}`);
  return parts.join(" + ");
};

export function totalRows(sale) {
  const r = [];
  if (sale.deliveryFee) r.push(["Delivery fee", money(sale.deliveryFee)]);
  if (sale.discount) r.push([`Discount${sale.discountReason ? ` (${sale.discountReason})` : ""}`, `-${money(sale.discount)}`]);
  r.push(["KABUUAN", money(sale.chargesTotal), true]);
  if (sale.refundToCharges) r.push(["Refund na ibinawas", `-${money(sale.refundToCharges)}`]);
  if (sale.refundToDebt) r.push(["Refund ibinawas sa utang", money(sale.refundToDebt)]);
  r.push(["BABAYARAN", money(sale.amountDue), true]);
  const parts = payParts(sale);
  for (const p of parts) {
    const how = p.method !== "CASH" || parts.length > 1 ? ` (${METHOD_LABEL[p.method]}${p.refNo ? " " + p.refNo : ""})` : "";
    r.push([`Ibinayad${how}`, money(p.amount)]);
  }
  if (sale.paymentStatus === "COD") r.push(["COD (babayaran sa rider)", money(sale.codDue), true]);
  if (sale.balanceDue) r.push(["Utang", money(sale.balanceDue), true]);
  if (sale.cashTendered !== null && sale.cashTendered !== undefined) {
    r.push([parts.length > 1 ? "Cash na inabot" : "Cash", money(sale.cashTendered)]);
    r.push(["Sukli", money(sale.change)]);
  }
  if (sale.cashRefund) r.push(["Ibinalik na cash (refund)", money(sale.cashRefund), true]);
  return r;
}

// ---------------------------------------------------------------- ESC/POS ---
const ESC = "\x1B";
const GS = "\x1D";
const CMD = {
  INIT: ESC + "@", LEFT: ESC + "a\x00", CENTER: ESC + "a\x01",
  BOLD_ON: ESC + "E\x01", BOLD_OFF: ESC + "E\x00",
  DOUBLE_ON: GS + "!\x11", DOUBLE_OFF: GS + "!\x00", CUT: GS + "V\x42\x00",
};
// ASCII lang ang ligtas sa karamihan ng thermal printer (walang ₱, ñ → n)
const ascii = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/₱/g, "P").replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[^\x20-\x7E]/g, "");
const wrap = (text, W) => {
  const out = [];
  let cur = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (!cur) cur = w;
    else if ((cur + " " + w).length <= W) cur += " " + w;
    else { out.push(cur); cur = w; }
  }
  if (cur) out.push(cur);
  return out.length ? out : [""];
};
// Kaliwa + kanan. Kapag hindi kasya, HINDI pinuputol (hal. ang "x2"): ang kaliwa ay
// sariling linya (wrapped) at ang halaga ay naka-align sa kanan sa susunod na linya.
const twoCol = (l, r, W) => {
  l = ascii(l); r = ascii(r);
  if (l.length + r.length < W) return l + " ".repeat(W - l.length - r.length) + r;
  const lines = wrap(l, W);
  if (r) lines.push(" ".repeat(Math.max(0, W - r.length)) + r);
  return lines.join("\n");
};
const whenShort = (d) =>
  new Date(d).toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" }).replace(",", "");

// ---- Header at footer (tenant = auth.receiptInfo) — iisa sa benta, bayad at singil, RawBT man o USB
export const DEFAULT_FOOTER = "Salamat po!";
export const footerLines = (info) => {
  const l = String(info?.footer || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  return l.length ? l : [DEFAULT_FOOTER];
};
const escHeader = (info, W) => {
  let s = CMD.INIT + CMD.CENTER + CMD.BOLD_ON + wrap(ascii(info?.businessName || "LPG Store"), W).join("\n") + "\n" + CMD.BOLD_OFF;
  for (const x of [info?.address, info?.contactNumber]) if (x) s += wrap(ascii(x), W).join("\n") + "\n";
  return s;
};
const escFooter = (info, W) => footerLines(info).flatMap((l) => wrap(ascii(l), W)).join("\n") + "\n\n\n" + CMD.CUT;
const htmlHeader = (info) => [`<b>${esc(info?.businessName || "LPG Store")}</b>`, esc(info?.address), esc(info?.contactNumber)].filter(Boolean).join("<br>");
const htmlFooter = (info) => footerLines(info).map(esc).join("<br>");

// Due dates ng utang (kung meron) — [["Dec 15, 2026", "500.00"], ...]
const dueDayLabel = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
export const dueReceiptRows = (sale) => (sale.dueSchedule || []).map((d, i) => [`${i + 1}. ${dueDayLabel(d.dueDay)}`, money(d.amount)]);

export function buildEscPos(sale, tenant, width = getPrinterWidth()) {
  const W = width === "58" ? 32 : 48;
  const hr = "-".repeat(W);
  let s = escHeader(tenant, W);
  if (sale.status === "VOIDED") s += CMD.BOLD_ON + "*** VOIDED ***\n" + CMD.BOLD_OFF;
  s += CMD.LEFT + hr + "\n";
  s += twoCol("Sale", saleNoLabel(sale.saleNo), W) + "\n";
  s += twoCol("Petsa", whenShort(sale.saleDate), W) + "\n";
  s += twoCol("Customer", sale.customerName, W) + "\n";
  s += twoCol("Cashier", sale.createdByName, W) + "\n" + hr + "\n";
  for (const row of receiptRows(sale)) s += twoCol(row.left, row.right, W) + "\n";
  s += hr + "\n";
  for (const [l, r, bold] of totalRows(sale)) s += (bold ? CMD.BOLD_ON : "") + twoCol(l, r, W) + "\n" + (bold ? CMD.BOLD_OFF : "");
  const due = dueReceiptRows(sale);
  if (due.length) {
    s += hr + "\n" + CMD.BOLD_ON + "Due dates ng utang:\n" + CMD.BOLD_OFF;
    for (const [l, r] of due) s += twoCol(l, r, W) + "\n";
  }
  s += hr + "\n" + CMD.CENTER + escFooter(tenant, W);
  return s;
}

export function printViaRawBT(sale, tenant, width) {
  const str = buildEscPos(sale, tenant, width);
  let bin = "";
  for (let i = 0; i < str.length; i++) bin += String.fromCharCode(str.charCodeAt(i) & 0xff);
  window.location.href = "rawbt:base64," + btoa(bin);
}

// ---------------------------------------------------------------- HTML/USB --
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function buildReceiptHtml(sale, tenant, width = getPrinterWidth()) {
  const mm = width === "58" ? 58 : 80;
  const rows = receiptRows(sale)
    .map((r) => `<tr class="${r.sub ? "sub" : ""}"><td>${esc(r.left)}</td><td class="r">${esc(r.right)}</td></tr>`).join("");
  const tots = totalRows(sale)
    .map(([l, r, b]) => `<tr class="${b ? "b" : ""}"><td>${esc(l)}</td><td class="r">${esc(r)}</td></tr>`).join("");
  const dueList = dueReceiptRows(sale);
  const due = dueList.length
    ? `<hr><b>Due dates ng utang:</b><table>${dueList.map(([l, r]) => `<tr><td>${esc(l)}</td><td class="r">${esc(r)}</td></tr>`).join("")}</table>`
    : "";
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(saleNoLabel(sale.saleNo))}</title>
<style>
  @page { size: ${mm}mm auto; margin: 0; }
  body { width: ${mm - 6}mm; margin: 0 auto; padding: 3mm 0; font: 11px/1.35 "Courier New", monospace; color: #000; }
  .c { text-align: center; } .r { text-align: right; white-space: nowrap; padding-left: 4px; }
  table { width: 100%; border-collapse: collapse; } td { vertical-align: top; }
  .sub td { font-size: 10px; } .b td { font-weight: bold; }
  hr { border: 0; border-top: 1px dashed #000; margin: 4px 0; }
  .void { font-weight: bold; font-size: 14px; border: 2px solid #000; padding: 2px; margin: 4px 0; }
</style></head><body>
<div class="c">${htmlHeader(tenant)}</div>
${sale.status === "VOIDED" ? '<div class="c void">VOIDED</div>' : ""}
<hr><table>
<tr><td>Sale ${esc(saleNoLabel(sale.saleNo))}</td><td class="r">${esc(when(sale.saleDate))}</td></tr>
<tr><td>Customer</td><td class="r">${esc(sale.customerName)}</td></tr>
<tr><td>Cashier</td><td class="r">${esc(sale.createdByName)}</td></tr>
</table><hr><table>${rows}</table><hr><table>${tots}</table>${due}<hr>
<div class="c">${htmlFooter(tenant)}</div>
<script>window.onload=function(){window.focus();window.print();}<\/script>
</body></html>`;
}

// ---------------------------------------------------------- Resibo ng BAYAD --
export const paymentNoLabel = (n) => `P-${String(n).padStart(6, "0")}`;
const paymentRows = (p) => [
  ["Bayad", paymentNoLabel(p.paymentNo)],
  ["Petsa", whenShort(p.date)],
  ["Customer", p.customerName],
  ["Cashier", p.createdByName],
  null,
  ["Utang bago", money(p.balanceBefore)],
  [`Inabot (${METHOD_LABEL[p.method] || p.method}${p.refNo ? ` ${p.refNo}` : ""})`, money(p.tendered)],
  ["Ibinawas sa utang", money(p.amount), true],
  ["Sukli", money(p.change)],
  ["NATITIRANG UTANG", money(p.balanceAfter), true],
];

export function buildPaymentEscPos(p, tenant, width = getPrinterWidth()) {
  const W = width === "58" ? 32 : 48;
  const hr = "-".repeat(W);
  let s = escHeader(tenant, W);
  s += "RESIBO NG BAYAD\n";
  if (p.status === "VOIDED") s += CMD.BOLD_ON + "*** VOIDED ***\n" + CMD.BOLD_OFF;
  s += CMD.LEFT + hr + "\n";
  for (const r of paymentRows(p)) {
    if (!r) { s += hr + "\n"; continue; }
    s += (r[2] ? CMD.BOLD_ON : "") + twoCol(r[0], r[1], W) + "\n" + (r[2] ? CMD.BOLD_OFF : "");
  }
  return s + hr + "\n" + CMD.CENTER + escFooter(tenant, W);
}

export function printPaymentRawBT(p, tenant, width) {
  const str = buildPaymentEscPos(p, tenant, width);
  let bin = "";
  for (let i = 0; i < str.length; i++) bin += String.fromCharCode(str.charCodeAt(i) & 0xff);
  window.location.href = "rawbt:base64," + btoa(bin);
}

export function printPaymentSystem(p, tenant, width = getPrinterWidth()) {
  const mm = width === "58" ? 58 : 80;
  const rows = paymentRows(p)
    .map((r) => (r ? `<tr class="${r[2] ? "b" : ""}"><td>${esc(r[0])}</td><td class="r">${esc(r[1])}</td></tr>` : '<tr><td colspan="2"><hr></td></tr>'))
    .join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(paymentNoLabel(p.paymentNo))}</title>
<style>@page{size:${mm}mm auto;margin:0}body{width:${mm - 6}mm;margin:0 auto;padding:3mm 0;font:11px/1.35 "Courier New",monospace}
.c{text-align:center}.r{text-align:right;white-space:nowrap;padding-left:4px}table{width:100%;border-collapse:collapse}.b td{font-weight:bold}
hr{border:0;border-top:1px dashed #000;margin:4px 0}</style></head><body>
<div class="c">${htmlHeader(tenant)}<br>RESIBO NG BAYAD${p.status === "VOIDED" ? "<br><b>VOIDED</b>" : ""}</div>
<hr><table>${rows}</table><hr><div class="c">${htmlFooter(tenant)}</div>
<script>window.onload=function(){window.focus();window.print();}<\/script></body></html>`;
  const w = window.open("", "_blank", "width=420,height=640");
  if (!w) { alert("Na-block ang popup. Payagan ang popups para sa site na ito."); return; }
  w.document.open();
  w.document.write(html);
  w.document.close();
}

export function printViaSystem(sale, tenant, width) {
  const w = window.open("", "_blank", "width=420,height=640");
  if (!w) { alert("Na-block ang popup. Payagan ang popups para sa site na ito."); return; }
  w.document.open();
  w.document.write(buildReceiptHtml(sale, tenant, width));
  w.document.close();
}

// ---------------------------------------------------------- SINGIL SA UTANG --
// st = GET /customers/:id/statement. Iisang listahan ng linya para sa preview, RawBT at USB/System.
// null = guhit; { l, r, b (bold), sub }
export function statementLines(st) {
  const day = (d) => new Date(d).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Manila" });
  const out = [{ l: "Customer", r: st.customer.name }, { l: "Petsa", r: whenShort(st.asOf) }, null];
  for (const r of st.rows) {
    // Ang note ng adjustment ay panloob — hindi ipiniprint sa customer
    const name = r.saleNo ? saleNoLabel(r.saleNo) : r.kind === "ADJUSTMENT" ? "Dating utang" : "Iba pang utang";
    out.push({ l: name, r: r.date ? day(r.date) : "" });
    if (r.saleNo && r.items) out.push({ l: `  ${r.items.replace(/×/g, "x")}`, r: "", sub: true });
    if (r.received > 0) {
      out.push({ l: "  Halaga", r: money(r.total), sub: true });
      out.push({ l: "  Bayad na", r: `-${money(r.received)}`, sub: true });
    }
    out.push({ l: "  Balanse", r: money(r.balance), b: true });
  }
  out.push(null, { l: "KABUUANG UTANG", r: money(st.total), b: true });
  if (st.lastPayment) out.push({ l: `Huling bayad (${day(st.lastPayment.date)})`, r: money(st.lastPayment.amount), sub: true });
  if (st.dues.length) {
    out.push(null, { l: "Due dates:", r: "", b: true });
    for (const d of st.dues) out.push({ l: `${dueDayLabel(d.dueDay)}${d.status === "OVERDUE" ? " (LAMPAS NA)" : d.status === "DUE_TODAY" ? " (NGAYON)" : ""}`, r: money(d.remaining) });
  }
  return out;
}

export function buildStatementEscPos(st, tenant, width = getPrinterWidth()) {
  const W = width === "58" ? 32 : 48;
  const hr = "-".repeat(W);
  let s = escHeader(tenant, W);
  s += CMD.BOLD_ON + "SINGIL SA UTANG\n" + CMD.BOLD_OFF + CMD.LEFT + hr + "\n";
  for (const x of statementLines(st)) s += x ? (x.b ? CMD.BOLD_ON : "") + twoCol(x.l, x.r, W) + "\n" + (x.b ? CMD.BOLD_OFF : "") : hr + "\n";
  return s + hr + "\n" + CMD.CENTER + "Hindi ito resibo ng bayad.\n" + escFooter(tenant, W);
}

export function printStatementRawBT(st, tenant, width) {
  // Lahat ay ASCII/ESC-POS byte na (tingnan ang ascii()), kaya ligtas sa btoa
  window.location.href = "rawbt:base64," + btoa(buildStatementEscPos(st, tenant, width));
}

export function buildStatementHtml(st, tenant, width = getPrinterWidth()) {
  const mm = width === "58" ? 58 : 80;
  const rows = statementLines(st)
    .map((x) => (x ? `<div class="row${x.b ? " b" : ""}${x.sub ? " sub" : ""}${x.l.startsWith("  ") ? " in" : ""}"><span>${esc(x.l.trim())}</span><span class="r">${esc(x.r)}</span></div>` : "<hr>"))
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Singil - ${esc(st.customer.name)}</title>
<style>@page{size:${mm}mm auto;margin:0}body{width:${mm - 6}mm;margin:0 auto;padding:3mm 0;font:11px/1.35 "Courier New",monospace;color:#000}
.c{text-align:center}.row{display:flex;justify-content:space-between}.r{text-align:right;padding-left:4px;overflow-wrap:break-word}.b{font-weight:bold}
.sub{font-size:10px}.in{padding-left:8px}hr{border:0;border-top:1px dashed #000;margin:4px 0}</style></head><body>
<div class="c">${htmlHeader(tenant)}<br><b>SINGIL SA UTANG</b></div>
<hr>${rows}<hr><div class="c">Hindi ito resibo ng bayad.<br>${htmlFooter(tenant)}</div>
<script>window.onload=function(){window.focus();window.print();}<\/script></body></html>`;
}

export function printStatementSystem(st, tenant, width) {
  const w = window.open("", "_blank", "width=420,height=640");
  if (!w) { alert("Na-block ang popup. Payagan ang popups para sa site na ito."); return; }
  w.document.open();
  w.document.write(buildStatementHtml(st, tenant, width));
  w.document.close();
}
