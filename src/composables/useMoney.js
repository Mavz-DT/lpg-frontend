// Display-only na formatting ng pera. Ang computation ng totals ay sa BACKEND.
const peso = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export const formatPeso = (value) => peso.format(Number(value) || 0);

export function useMoney() {
  return { formatPeso };
}
