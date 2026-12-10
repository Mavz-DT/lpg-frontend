// Due dates ng utang (1–5) — kapareho ng API (services/utangDueService.js)
export const MAX_DUE_DATES = 5;
export const DUE_GAP_DAYS = 15; // default na pagitan ng mga due date

const C = (v) => Math.round(Number(v || 0) * 100);
export const addDays = (day, n) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
// Pantay na hati (sentimo); ang sobra ay sa huli
export const equalSplit = (total, n) => {
  const t = C(total);
  const base = Math.floor(t / n);
  return Array.from({ length: n }, (_, i) => ((i === n - 1 ? t - base * (n - 1) : base) / 100).toFixed(2));
};
export const makeRows = (n, startDay, total) => {
  const amts = equalSplit(total, n);
  return Array.from({ length: n }, (_, i) => ({ dueDay: addDays(startDay, DUE_GAP_DAYS * (i + 1)), amount: amts[i] }));
};
// "" kapag ayos; kung hindi, ang mensahe
export const dueError = (rows, total, minDay) => {
  for (let i = 0; i < rows.length; i++) {
    const d = rows[i].dueDay;
    if (!d) return `Ilagay ang petsa ng due date #${i + 1}.`;
    if (minDay && d < minDay) return `Ang due date #${i + 1} ay bago pa ang petsa ng benta.`;
    if (i > 0 && d <= rows[i - 1].dueDay) return "Dapat sunod-sunod (pataas) ang mga due date at walang doble.";
    if (!(C(rows[i].amount) > 0)) return `Dapat higit sa 0 ang halaga ng due date #${i + 1}.`;
  }
  const sum = rows.reduce((s, r) => s + C(r.amount), 0);
  if (rows.length && sum !== C(total)) return `Ang kabuuan (₱${(sum / 100).toFixed(2)}) ay dapat ₱${(C(total) / 100).toFixed(2)}.`;
  return "";
};
export const duePayload = (rows) => rows.map((r) => ({ dueDay: r.dueDay, amount: Number(r.amount) }));

export const DUE_STATUS = {
  OVERDUE: { label: "Overdue", cls: "text-bg-danger" },
  DUE_TODAY: { label: "Due ngayon", cls: "text-bg-warning" },
  UPCOMING: { label: "Paparating", cls: "text-bg-light border" },
  PAID: { label: "Bayad na", cls: "text-bg-success" },
};
export const fmtDueDay = (day, withYear = true) =>
  day ? new Date(`${day}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" }) : "—";
export const dueWhen = (i) =>
  i.status === "PAID" ? "" : i.daysLeft < 0 ? `lampas ${-i.daysLeft} araw` : i.daysLeft === 0 ? "ngayon" : `sa ${i.daysLeft} araw`;
