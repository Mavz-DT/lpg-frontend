// ============================================================================
// OFFLINE QUOTE — kopya ng computeSale ng API para sa mga benta na pwede offline.
// Ang server pa rin ang masusunod pagdating ng benta (muling kinukuwenta doon gamit ang
// presyo sa oras ng benta). Dito: Refill, Swap, New Set, Borrow at Accessory lang.
// Hindi pwede offline: Return (kailangan ang hiniram ng customer), Hulugan, Delivery,
// Backdate, at due dates ng utang.
// ============================================================================
import { DISCOUNT_TYPES, discountOf, minusMoney } from "../utils/customerDiscount.js";

const C = (v) => Math.round(Number(v || 0) * 100);
const P = (c) => Math.round(c) / 100;
const has = (v) => v !== undefined && v !== null && v !== "";
const label = (p) => `${p.brand} ${p.size}`;

export const OFFLINE_LINE_TYPES = ["REFILL", "SWAP", "NEW_SET", "BORROW", "ACCESSORY"];

export class OfflineError extends Error {}

// Presyo sa oras na iyon: ang huling naka-schedule na umiral na, o ang kasalukuyan
export function priceAt(p, at = new Date()) {
  let cur = { refillPrice: p.refillPrice, newSetPrice: p.newSetPrice, depositAmount: p.depositAmount };
  for (const s of p.scheduled || []) {
    if (new Date(s.effectiveFrom) <= at) cur = { refillPrice: s.refillPrice, newSetPrice: s.newSetPrice, depositAmount: s.depositAmount };
  }
  return cur;
}

export function offlineQuote(body, { products, settings = {}, customer = null, at = new Date() }) {
  const byId = new Map(products.map((p) => [String(p._id), p]));
  const lines = [];
  let gas = 0, swapFees = 0, accessories = 0, deposits = 0, kg = 0;
  if (!body.lines?.length) throw new OfflineError("Walang item sa benta.");
  for (const [i, raw] of body.lines.entries()) {
    const n = i + 1;
    const type = raw.lineType;
    if (!OFFLINE_LINE_TYPES.includes(type)) throw new OfflineError(`Hindi pwede ang ${type === "RETURN" ? "Return" : type === "INSTALLMENT" ? "Hulugan" : type} habang offline.`);
    const product = byId.get(String(raw.productId));
    if (!product) throw new OfflineError(`Line ${n}: hindi makita ang produkto (i-refresh pagbalik ng internet).`);
    const qty = Number(raw.qty);
    if (!(qty >= 1)) throw new OfflineError(`Line ${n}: invalid na dami.`);
    const price = priceAt(product, at);
    const line = {
      lineType: type, product: product._id, brand: product.brand, size: product.size, qty,
      listPrice: 0, unitPrice: 0, priceOverridden: false, lineTotal: 0,
      emptyProduct: null, emptyBrand: "", swapFee: 0, swapFeeTotal: 0, depositAmount: 0, depositTotal: 0, refundTotal: 0,
    };
    line.listPrice = type === "NEW_SET" ? price.newSetPrice : price.refillPrice;
    if (type === "NEW_SET" && !(line.listPrice > 0)) throw new OfflineError(`Line ${n}: walang New Set ang ${label(product)}.`);
    line.unitPrice = has(raw.unitPrice) ? Number(raw.unitPrice)
      : raw.useCustomerDiscount && DISCOUNT_TYPES.includes(type) ? minusMoney(line.listPrice, discountOf(customer, product._id)) : line.listPrice;
    line.priceOverridden = C(line.unitPrice) !== C(line.listPrice);
    line.lineTotal = P(C(line.unitPrice) * qty);
    if (type === "ACCESSORY") accessories += C(line.lineTotal);
    else { gas += C(line.lineTotal); kg += (parseFloat(product.size) || 0) * qty; }

    if (type === "REFILL" || type === "SWAP") {
      const empty = has(raw.emptyProductId) ? byId.get(String(raw.emptyProductId)) : product;
      if (!empty) throw new OfflineError(`Line ${n}: hindi makita ang empty.`);
      const cross = String(empty._id) !== String(product._id);
      if (type === "SWAP" && !cross) line.lineType = "REFILL";
      if (cross) line.swapFee = has(raw.swapFee) ? Number(raw.swapFee) : settings.crossBrandSwapFee || 0;
      line.emptyProduct = empty._id;
      line.emptyBrand = empty.brand;
      line.swapFeeTotal = P(C(line.swapFee) * qty);
      swapFees += C(line.swapFeeTotal);
    } else if (type === "BORROW") {
      if (!customer) throw new OfflineError("Kailangan ng customer para sa Borrow.");
      line.depositAmount = has(raw.depositAmount) ? Number(raw.depositAmount) : price.depositAmount || 0;
      line.depositTotal = P(C(line.depositAmount) * qty);
      deposits += C(line.depositTotal);
    }
    lines.push(line);
  }
  if (body.delivery?.enabled) throw new OfflineError("Hindi pwede ang delivery habang offline.");
  const delivery = settings.enableDelivery && has(body.deliveryFee) ? C(body.deliveryFee) : 0;
  const discount = C(body.discount);
  if (discount > gas + swapFees + accessories + delivery) throw new OfflineError("Lampas ang discount sa singil.");
  if (discount > 0 && String(body.discountReason || "").trim().length < 2) throw new OfflineError("Ilagay ang dahilan ng discount.");
  const charges = gas + swapFees + accessories + deposits + delivery - discount;
  return {
    type: new Set(lines.map((l) => l.lineType)).size === 1 ? lines[0].lineType : "MIXED",
    lines,
    gasTotal: P(gas), swapFeeTotal: P(swapFees), accessoryTotal: P(accessories), installmentDownTotal: 0,
    depositTotal: P(deposits), deliveryFee: P(delivery), discount: P(discount), discountReason: String(body.discountReason || "").trim(),
    chargesTotal: P(charges), refundTotal: 0, refundToDebt: 0, refundToCharges: 0, cashRefund: 0,
    amountDue: P(charges), kgTotal: Math.round(kg * 1000) / 1000,
    shortages: [], offline: true,
  };
}

// Bayad (gaya ng server): PAID / CREDIT / PARTIAL. `payments` = split (2+ paraan)
export function offlinePayment(q, { paymentMode, amountPaid, cashTendered, payments, settings, customer }) {
  const due = C(q.amountDue);
  let paid;
  const split = due > 0 && ["PAID", "PARTIAL"].includes(paymentMode) && payments?.length ? payments : null;
  if (split) {
    paid = split.reduce((s, p) => s + C(p.amount), 0);
    if (paymentMode === "PAID" ? paid !== due : paid >= due) throw new OfflineError("Hindi tugma ang split payment sa babayaran.");
  } else if (due === 0 || paymentMode === "PAID") paid = due;
  else if (paymentMode === "CREDIT") paid = 0;
  else if (paymentMode === "PARTIAL") {
    paid = C(amountPaid);
    if (paid <= 0 || paid >= due) throw new OfflineError("Sa PARTIAL, dapat higit sa 0 at kulang sa kabuuan ang ibinayad.");
  } else throw new OfflineError("Hindi pwede ang COD habang offline.");
  const balance = due - paid;
  if (balance > 0 && (!settings.enableCredit || !customer)) throw new OfflineError("Kailangan ng customer (at naka-on ang utang) para sa utang.");
  let tendered = null, change = 0;
  if (has(cashTendered)) {
    tendered = C(cashTendered);
    const cashPart = split ? C(split.find((p) => p.method === "CASH")?.amount) : paid;
    if (tendered < cashPart) throw new OfflineError("Kulang ang cash na ibinigay.");
    change = tendered - cashPart;
  }
  return {
    amountPaid: P(paid), balanceDue: P(balance), cashTendered: tendered === null ? null : P(tendered), change: P(change),
    ...(split ? { splitPayments: split } : {}),
    paymentStatus: balance === 0 ? "PAID" : paid === 0 ? "CREDIT" : "PARTIAL",
  };
}
