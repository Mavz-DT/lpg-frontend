// PHT display helpers (kapareho ng backend utils/phTime.js — 3:00 AM ang simula ng araw)
const HOUR = 60 * 60 * 1000;

// "YYYY-MM-DD" ng business day (bago mag-3AM = kahapon pa)
export const businessDay = (date = new Date()) =>
  new Date(new Date(date).getTime() + 5 * HOUR).toISOString().slice(0, 10);

export const formatLongDatePH = (date = new Date()) =>
  new Date(date).toLocaleDateString("en-PH", {
    weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Manila",
  });

export const formatTimePH = (date) =>
  new Date(date).toLocaleTimeString("en-PH", {
    hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "Asia/Manila",
  });
