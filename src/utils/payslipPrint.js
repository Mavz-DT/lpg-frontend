// ============================================================================
// I-print ang payslip (bubukas sa bagong window → Print / Save as PDF).
// ============================================================================
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const peso = (n) => `₱${Number(n || 0).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const STATUS = { PRESENT: "Present", LATE: "Late", HALFDAY: "Half day", OT: "OT", ABSENT: "Absent", RESTDAY: "Rest day" };

export function payslipHtml(p, { businessName = "", employee = {} } = {}) {
  const rows = p.entries.map((e) => `<tr><td>${esc(e.day)}</td><td>${esc(STATUS[e.status] || e.status)}${e.otHours ? ` (${e.otHours}h)` : ""}</td><td class="r">${peso(e.basePay)}${e.otPay ? `<br><span class="muted">OT ${peso(e.otPay)}</span>` : ""}</td><td class="r">${e.adjustment ? peso(e.adjustment) : ""}</td><td>${esc(e.remarks)}</td></tr>`).join("");
  const line = (label, v, neg = false) => (Number(v) ? `<tr><td>${esc(label)}</td><td class="r">${neg ? "−" : ""}${peso(v)}</td></tr>` : "");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Payslip ${esc(p.employeeName)} ${esc(p.from)}</title>
<style>body{font-family:Arial,sans-serif;font-size:12px;margin:24px;color:#222}h1{font-size:16px;margin:0}h2{font-size:13px;margin:4px 0 12px;color:#555}
table{width:100%;border-collapse:collapse;margin-bottom:12px}td,th{border-bottom:1px solid #ddd;padding:4px 6px;text-align:left}.r{text-align:right}
.tot td{font-weight:bold;border-top:2px solid #222}.net{font-size:15px}.muted{color:#777}@media print{button{display:none}}</style></head><body>
<h1>${esc(businessName)}</h1><h2>${p.kind === "DAILY" ? `SAHOD · ${esc(p.from)}` : `PAYSLIP · ${esc(p.from)} hanggang ${esc(p.to)}`}</h2>
<p><strong>${esc(p.employeeName)}</strong> ${employee.position ? `· ${esc(employee.position)}` : ""}<br><span class="muted">${employee.rateType === "MONTHLY" ? `Monthly rate: ${peso(employee.monthlyRate)}` : `Daily rate: ${peso(employee.dailyRate)}`}</span></p>
<table><thead><tr><th>Petsa</th><th>Status</th><th class="r">Sahod</th><th class="r">Adjustment</th><th>Remarks</th></tr></thead><tbody>${rows}</tbody></table>
<table><tbody>${line("Base pay", (p.totalBasePay || 0) - (p.totalOtPay || 0))}${line("Overtime (OT)", p.totalOtPay)}${line("Adjustments", p.totalAdjustments)}${line("Meal allowance", p.mealAllowance)}${line(`Allowance ${p.otherAllowanceRemarks || ""}`, p.otherAllowance)}${line(`Bonus ${p.bonusRemarks || ""}`, p.bonus)}${line("Cash advance (bale)", p.cashAdvance)}
${line("SSS", p.sss, true)}${line("PhilHealth", p.philhealth, true)}${line("Pag-IBIG", p.pagibig, true)}${line("Bale (kaltas)", p.loanDeduction, true)}${line(`Other deduction ${p.otherDeductionRemarks || ""}`, p.otherDeduction, true)}
<tr class="tot net"><td>NET PAY</td><td class="r">${peso(p.netPay)}</td></tr></tbody></table>
<p class="muted">${p.paid ? `Bayad: ${esc(p.paidDay)}` : "Hindi pa bayad"}</p>
<p style="margin-top:40px">______________________<br>Pirma ng empleyado</p>
<button onclick="window.print()">Print</button></body></html>`;
}

export function printPayslip(p, opts) {
  const w = window.open("", "_blank", "width=720,height=900");
  if (!w) { alert("Na-block ang popup. Payagan ang popups para ma-print."); return; }
  w.document.write(payslipHtml(p, opts));
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
}
