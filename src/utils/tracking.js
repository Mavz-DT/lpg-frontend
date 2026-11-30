// Customer tracking (konsumo mula sa huling 3 order) — display helpers. Ang compute ay sa backend.
export const STATUS_META = {
  OVERDUE: { cls: "text-bg-danger", label: "Overdue", icon: "bi-exclamation-octagon" },
  DUE: { cls: "text-bg-warning", label: "Malapit na", icon: "bi-alarm" },
  LAPSED: { cls: "text-bg-dark", label: "Matagal nang wala", icon: "bi-person-dash" },
  ESTIMATE: { cls: "text-bg-info", label: "Tantiya (2 order)", icon: "bi-hourglass" },
  OK: { cls: "text-bg-success", label: "On track", icon: "bi-check-circle" },
  NEW: { cls: "text-bg-light border", label: "1 order pa lang", icon: "bi-person-plus" },
  NONE: { cls: "text-bg-light border", label: "Wala pang order", icon: "bi-dash-circle" },
};
export const STATUS_ORDER = ["OVERDUE", "DUE", "LAPSED", "ESTIMATE", "OK", "NEW", "NONE"];

// "YYYY-MM-DD" (business day) → "Nob 30"
export const fmtBizDay = (day, withYear = false) =>
  day ? new Date(`${day}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" }) : "—";

export const dueText = (n) => (n === null || n === undefined ? "—" : n > 0 ? `sa ${n} araw` : n === 0 ? "ngayon" : `lampas ${-n} araw`);
export const tel = (n) => (n ? `tel:${n}` : null);
