// Discount kada tangke ng customer (Customer.priceDiscounts). Gas lang: hindi New Set o accessory.
export const DISCOUNT_TYPES = ["REFILL", "SWAP", "BORROW", "INSTALLMENT"];
export const discountEntry = (customer, productId) =>
  (customer?.priceDiscounts || []).find((d) => String(d.product) === String(productId)) || null;
export const discountOf = (customer, productId) => discountEntry(customer, productId)?.amount || 0;
export const minusMoney = (a, b) => Math.max(0, Math.round((Number(a || 0) - Number(b || 0)) * 100) / 100);
export const DISCOUNT_SOURCE = { CUSTOMER: "Customer form", POS: "Daily Sales", MERGE: "Merge" };
// Form ({ id: halaga }) <-> API. Ang mga nagbago lang ang ipinapadala.
export const discountForm = (list = []) => Object.fromEntries(list.filter((d) => d.amount > 0).map((d) => [String(d.product), d.amount]));
export const discountPayload = (form, current = []) => {
  const now = new Map(current.map((d) => [String(d.product), d.amount]));
  return Object.entries(form)
    .map(([productId, v]) => ({ productId, amount: Number(v || 0) }))
    .filter((d) => d.amount !== (now.get(d.productId) || 0));
};
