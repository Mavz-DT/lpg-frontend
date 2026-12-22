// ============================================================================
// OFFLINE SYNC ng POS — maliit ang egress:
//  • Products: GET /products na may If-None-Match → 304 (walang laman) kapag walang nagbago.
//  • Customers: delta (updatedAt > cursor); buong download sa una lang (o kada 7 araw).
//  • Kailan: pagbukas ng app, pagbalik ng internet, at kada 20 minuto. Hindi bawat ilang segundo.
//  • Upload: POST /sales/sync (hanggang 50 kada request); maikli ang sagot; clientId = idempotency.
// ============================================================================
import { reactive } from "vue";
import api from "../services/api.js";
import { openDb, dbName, kvGet, kvSet, getAll, count, put, del, applyCustomers } from "./db.js";

const PULL_EVERY_MS = 20 * 60 * 1000;
const FULL_EVERY_MS = 7 * 24 * 60 * 60 * 1000;
const BATCH = 50;

export const offline = reactive({
  online: typeof navigator === "undefined" ? true : navigator.onLine,
  ready: false,      // may kopya na ng products sa device
  pending: 0,        // benta na hindi pa naipapadala
  failed: [],        // tinanggihan ng server (kailangang ayusin)
  syncing: false,
  lastPull: null,
  lastPush: null,    // { at, sent } — huling matagumpay na pagpapadala
  error: "",
  cashPending: [],   // Cash Count na hindi pa naipapadala: [{ day, at, failed? }]
});

let db = null;
let key = "";
let timer = null;
let started = false;

// Network error = axios na walang sagot mula sa server (hindi ang ibang error, hal. IndexedDB)
const isNetErr = (e) => !!e?.isAxiosError && !e.response;
// Pagkatapos ng sagot (kahit error), alam nating may internet; kapag walang sagot, wala
const markNet = (ok) => { offline.online = ok; };

async function useDb(auth) {
  const k = auth?.tenant?.slug && auth?.user?.id ? dbName(auth.tenant.slug, auth.user.id) : "";
  if (!k) return null;
  if (k !== key) {
    key = k;
    db = await openDb(k);
    offline.ready = !!(await kvGet(db, "products"));
    offline.lastPull = (await kvGet(db, "lastPull")) || null;
    await refreshCounts();
  }
  return db;
}

async function refreshCounts() {
  if (!db) return;
  const all = await getAll(db, "outbox");
  offline.pending = all.filter((s) => !s.failed).length;
  offline.failed = all.filter((s) => s.failed);
  const cp = (await kvGet(db, "cashPending")) || {};
  offline.cashPending = Object.entries(cp).map(([day, v]) => ({ day, at: v.at, failed: v.failed || null }));
}

// ---------------------------------------------------------------- pull ------
async function pullProducts() {
  const etag = await kvGet(db, "productsEtag");
  const r = await api.get("/products", { headers: etag ? { "If-None-Match": etag } : {}, validateStatus: (s) => s === 200 || s === 304 });
  if (r.status === 200) {
    await kvSet(db, "products", JSON.parse(JSON.stringify(r.data)));
    await kvSet(db, "productsEtag", r.headers.etag || "");
  }
  offline.ready = true;
}

async function pullCustomers() {
  const lastFull = (await kvGet(db, "customersFullAt")) || 0;
  let cursor = Date.now() - lastFull > FULL_EVERY_MS ? null : await kvGet(db, "customersCursor");
  const etagKey = "customersEtag";
  let first = true;
  for (let page = 0; page < 50; page++) {
    const etag = cursor ? await kvGet(db, etagKey) : null;
    const r = await api.get("/sync/customers", {
      params: cursor ? { since: cursor } : {},
      headers: etag && first ? { "If-None-Match": etag } : {},
      validateStatus: (s) => s === 200 || s === 304,
    });
    if (r.status === 304) return;
    const d = r.data;
    await applyCustomers(db, d.rows, { clear: d.full });
    if (d.full) await kvSet(db, "customersFullAt", Date.now());
    if (d.cursor) await kvSet(db, "customersCursor", d.cursor);
    await kvSet(db, etagKey, d.more ? "" : r.headers.etag || "");
    cursor = d.cursor;
    first = false;
    if (!d.more) return;
  }
}

export async function pull(auth, { force = false } = {}) {
  if (!(await useDb(auth))) return;
  const last = (await kvGet(db, "lastPull")) || 0;
  if (!force && Date.now() - last < 60 * 1000) return; // iwas sunod-sunod na pull
  try {
    await pullProducts();
    await pullCustomers();
    await kvSet(db, "settings", JSON.parse(JSON.stringify(auth.settings || {}))); // plain object (hindi Proxy)
    await kvSet(db, "lastPull", Date.now());
    offline.lastPull = Date.now();
    markNet(true);
  } catch (e) {
    if (isNetErr(e)) markNet(false);
    else console.warn("[offline] pull", e);
  }
}

// ---------------------------------------------------------------- push ------
export async function push(auth) {
  if (!(await useDb(auth))) return;
  const all = (await getAll(db, "outbox")).filter((s) => !s.failed).sort((a, b) => a.queuedAt - b.queuedAt);
  if (!all.length) return;
  let sent = 0;
  for (let i = 0; i < all.length; i += BATCH) {
    const chunk = all.slice(i, i + BATCH);
    let r;
    try {
      r = await api.post("/sales/sync", { sales: chunk.map((s) => s.body) });
      markNet(true);
    } catch (e) {
      if (isNetErr(e)) { markNet(false); break; }
      offline.error = e.response?.data?.message || "Hindi maipadala ang offline na benta.";
      break;
    }
    for (const res of r.data.results) {
      const item = chunk.find((s) => s.clientId === res.clientId);
      if (!item) continue;
      if (res.ok) { await del(db, "outbox", item.clientId); sent++; }
      else if (!res.retry) await put(db, "outbox", { ...item, failed: { code: res.code, message: res.message, at: Date.now() } });
    }
  }
  if (sent) offline.lastPush = { at: Date.now(), sent };
  await pushCashCounts();
  await refreshCounts();
  // Nagbago ang utang ng customer dahil sa mga benta → kunin ang delta
  if (sent) await pull(auth, { force: true });
}

// Cash Count na ginawa offline — ipinapadala PAGKATAPOS ng mga benta (para tama ang dapat na laman)
async function pushCashCounts() {
  const cp = (await kvGet(db, "cashPending")) || {};
  let changed = false;
  for (const [day, v] of Object.entries(cp)) {
    if (v.failed) continue;
    try {
      const r = await api.put(`/cash-count/${day}`, v.body);
      await kvSet(db, `cashDay:${day}`, { ...JSON.parse(JSON.stringify(r.data)), asOf: Date.now() });
      delete cp[day];
      changed = true;
      markNet(true);
    } catch (e) {
      if (isNetErr(e)) { markNet(false); break; }
      if ((e.response?.status || 0) >= 500) break;
      cp[day] = { ...v, failed: { message: e.response?.data?.message || "Hindi tinanggap.", at: Date.now() } };
      changed = true;
    }
  }
  if (changed) await kvSet(db, "cashPending", cp);
}

export async function syncNow(auth) {
  if (offline.syncing) return;
  offline.syncing = true;
  offline.error = "";
  try {
    await push(auth);
    await pull(auth, { force: true });
  } finally {
    offline.syncing = false;
  }
}

// ------------------------------------------------------------- lifecycle ----
// Tinatawag sa MainLayout (POS user lang): sync sa pagbukas, pagbalik ng net, at kada 20 min
export function startOfflineSync(auth) {
  if (started) return;
  started = true;
  const run = () => syncNow(auth).catch(() => {});
  window.addEventListener("online", () => { offline.online = true; run(); });
  window.addEventListener("offline", () => { offline.online = false; });
  timer = setInterval(run, PULL_EVERY_MS);
  run();
}
export function stopOfflineSync() {
  clearInterval(timer);
  started = false;
}

// ----------------------------------------------------------- para sa POS ----
export async function cachedProducts(auth) {
  if (!(await useDb(auth))) return null;
  return (await kvGet(db, "products")) || null;
}

// Hanap sa kopya ng customers (pangalan: simula ng bawat salita; numero: kahit saang bahagi)
export async function searchCachedCustomers(auth, q) {
  if (!(await useDb(auth))) return [];
  const s = String(q || "").trim().toLowerCase();
  if (!s) return [];
  const digits = /^[\d\s+()-]+$/.test(s) ? s.replace(/\D/g, "") : "";
  const tokens = s.split(/\s+/).filter(Boolean);
  const all = await getAll(db, "customers");
  return all
    .filter((c) => {
      if (digits) return String(c.contactNumber || "").replace(/\D/g, "").includes(digits);
      const words = String(c.name || "").toLowerCase().split(/\s+/);
      return tokens.every((t) => words.some((w) => w.startsWith(t)));
    })
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 10)
    .map((c) => ({ ...c, cylindersHeld: [], offline: true }));
}

// Bagong discount na na-set sa offline na benta → sa kopya ng device (para gamit na sa susunod na order)
export async function cacheDiscounts(auth, customerId, changes) {
  if (!customerId || !changes.length || !(await useDb(auth))) return;
  const c = (await getAll(db, "customers")).find((x) => x._id === customerId);
  if (!c) return;
  const map = new Map((c.priceDiscounts || []).map((d) => [String(d.product), d]));
  for (const ch of changes) map.set(ch.product, { product: ch.product, amount: ch.amount });
  await put(db, "customers", { ...c, priceDiscounts: [...map.values()] });
}

export async function queueSale(auth, item) {
  if (!(await useDb(auth))) throw new Error("Walang offline storage sa device na ito.");
  await put(db, "outbox", JSON.parse(JSON.stringify({ ...item, queuedAt: Date.now() })));
  await refreshCounts();
}

export async function dismissFailed(auth, clientId) {
  if (!(await useDb(auth))) return;
  await del(db, "outbox", clientId);
  await refreshCounts();
}

export async function outboxItems(auth) {
  if (!(await useDb(auth))) return [];
  return (await getAll(db, "outbox")).sort((a, b) => a.queuedAt - b.queuedAt);
}

export const isNetworkError = isNetErr;

// ------------------------------------------------------- para sa Cash Count ----
// Kopya ng huling sagot ng server para sa isang araw (para sa offline na tantiya)
export async function cacheCashDay(auth, data) {
  if (!(await useDb(auth))) return;
  await kvSet(db, `cashDay:${data.day}`, { ...JSON.parse(JSON.stringify(data)), asOf: Date.now() });
}
// Offline na tantiya: huling datos ng server + cash ng mga offline na benta sa device ngayong araw
export async function offlineCashDay(auth, day) {
  if (!(await useDb(auth))) return null;
  const base = await kvGet(db, `cashDay:${day}`);
  const settings = (await kvGet(db, "settings")) || {};
  const pend = ((await kvGet(db, "cashPending")) || {})[day];
  const sales = (await getAll(db, "outbox")).filter((s) => !s.failed && s.summary?.day === day);
  const extra = Math.round(sales.reduce((t, s) => t + (Number(s.summary?.cash) || 0), 0) * 100) / 100;
  const opening = pend?.body?.opening ?? base?.opening ?? Number(settings.defaultOpeningCash || 0);
  const cashIn = Math.round(((base?.cashIn || 0) + extra) * 100) / 100;
  const cashOut = base?.cashOut || 0;
  return {
    day, opening, openingSet: !!(pend?.body?.opening !== undefined || base?.openingSet),
    cashIn, cashOut, cashOnHand: Math.round((cashIn - cashOut) * 100) / 100,
    expected: Math.round((opening + cashIn - cashOut) * 100) / 100,
    ...(pend && (pend.body.counted !== undefined || pend.body.denominations)
      ? { counted: pend.body.counted ?? Math.round((pend.body.denominations || []).reduce((t, d) => t + d.v * d.n, 0) * 100) / 100, denominations: pend.body.denominations || [] }
      : { counted: base?.counted ?? null, denominations: base?.denominations || [] }),
    note: pend?.body?.note ?? base?.note ?? "",
    countedByName: base?.countedByName || "", countedAt: base?.countedAt || null,
    edits: base?.edits || [], denoms: base?.denoms || [1000, 500, 200, 100, 50, 20, 10, 5, 1, 0.25],
    estimate: true, hasBase: !!base, baseAsOf: base?.asOf || null, offlineSales: sales.length, pending: !!pend,
  };
}
export async function queueCashCount(auth, day, body) {
  if (!(await useDb(auth))) throw new Error("Walang offline storage sa device na ito.");
  const cp = (await kvGet(db, "cashPending")) || {};
  const prev = cp[day]?.failed ? {} : cp[day]?.body || {};
  cp[day] = { body: JSON.parse(JSON.stringify({ ...prev, ...body, offlineAt: new Date().toISOString() })), at: Date.now() };
  await kvSet(db, "cashPending", cp);
  await refreshCounts();
}
export async function dismissCashCount(auth, day) {
  if (!(await useDb(auth))) return;
  const cp = (await kvGet(db, "cashPending")) || {};
  delete cp[day];
  await kvSet(db, "cashPending", cp);
  await refreshCounts();
}
