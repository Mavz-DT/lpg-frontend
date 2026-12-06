import { formatPeso } from "../../../composables/useMoney.js";
import { businessDay } from "../../../utils/phTime.js";

// Mga helper na pinagsasaluhan ng mga tab ng Reports (gaya ng WRS layout)
export const today = businessDay();
export const thisMonth = today.slice(0, 7);
export const thisYear = Number(today.slice(0, 4));

export const MONTHS = ["Enero", "Pebrero", "Marso", "Abril", "Mayo", "Hunyo", "Hulyo", "Agosto", "Setyembre", "Oktubre", "Nobyembre", "Disyembre"];
export const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Lin", "Lun", "Mar", "Miy", "Huw", "Biy", "Sab"];

export const addDays = (d, n) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const daysInMonth = (ym) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();
// Range ng isang buwan, hanggang ngayon lang kung kasalukuyang buwan
export const monthRange = (ym) => {
  const end = `${ym}-${String(daysInMonth(ym)).padStart(2, "0")}`;
  return { from: `${ym}-01`, to: end > today ? today : end };
};
export const yearRange = (y) => ({ from: `${y}-01-01`, to: `${y}-12-31` > today ? today : `${y}-12-31` });
export const weekday = (d) => WEEKDAYS[new Date(`${d}T00:00:00Z`).getUTCDay()];
export const monthLabel = (ym) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
export const dayLabel = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", day: "numeric", timeZone: "UTC" });

export const peso = (v) => formatPeso(v || 0);
export const kg = (v) => `${Number(v || 0).toLocaleString("en-PH", { maximumFractionDigits: 1 })} kg`;
export const int = (v) => Number(v || 0).toLocaleString("en-PH");
export const r2 = (n) => Math.round((n || 0) * 100) / 100;
export const pct = (c, p) => (p ? Math.round(((c - p) / p) * 100) : null);

// Kabuuan ng mga numerong column ng rows (para sa TOTAL row)
export const sumRows = (rows, columns) => {
  const out = {};
  for (const c of columns) {
    if (!["money", "int", "kg"].includes(c.type)) continue;
    out[c.key] = r2(rows.reduce((s, r) => s + (Number(c.get ? c.get(r) : r[c.key]) || 0), 0));
  }
  return out;
};
// DAILY AVG = kabuuan ÷ bukas na araw (total = flat na object, susi = c.key)
export const avgRow = (total, columns, days) => {
  const out = {};
  for (const c of columns) {
    if (!["money", "int", "kg"].includes(c.type) || c.noAvg) continue;
    const v = Number(total[c.key]) || 0;
    out[c.key] = days ? r2(v / days) : 0;
  }
  return out;
};

// Gawing flat ang mga numerong cell ng isang row (susi = c.key) — para sa TOTAL na galing sa API
export const flat = (row, columns) => Object.fromEntries(columns.filter((c) => c.type !== "text").map((c) => [c.key, c.get ? c.get(row) : row?.[c.key]]));
