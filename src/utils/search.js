// Simpleng text search para sa mga table: hindi case-sensitive, at lahat ng salita sa
// query ay dapat makita sa kahit alin sa mga field (hal. "petron 11" → "Petron 11kg").
export const norm = (v) => String(v ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function matches(query, ...fields) {
  const words = norm(query).trim().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = fields.map(norm).join(" ");
  return words.every((w) => hay.includes(w));
}
