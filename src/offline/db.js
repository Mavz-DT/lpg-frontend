// ============================================================================
// IndexedDB para sa offline mode ng POS (walang dagdag na library).
// Isang database kada negosyo + user (hiwalay ang branch at ang bawat cashier):
//   kv        — maliliit na value (products + ETag, cursor ng customers, oras ng sync)
//   customers — kopya ng customers (delta sync)
//   outbox    — mga benta na hindi pa naipapadala (key: clientId)
// ============================================================================
const VERSION = 1;
const conns = new Map();

export const dbName = (tenantId, userId) => `lpg-offline-${tenantId}-${userId}`;

export function openDb(name) {
  if (conns.has(name)) return conns.get(name);
  const p = new Promise((resolve, reject) => {
    const req = indexedDB.open(name, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
      if (!db.objectStoreNames.contains("customers")) db.createObjectStore("customers", { keyPath: "_id" });
      if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "clientId" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  conns.set(name, p);
  p.catch(() => conns.delete(name));
  return p;
}

const done = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = () => reject(tx.error);
  tx.onabort = () => reject(tx.error);
});
const reqP = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

export async function kvGet(db, key) { return reqP(db.transaction("kv").objectStore("kv").get(key)); }
export async function kvSet(db, key, value) { const tx = db.transaction("kv", "readwrite"); tx.objectStore("kv").put(value, key); return done(tx); }

export async function getAll(db, store) { return reqP(db.transaction(store).objectStore(store).getAll()); }
export async function count(db, store) { return reqP(db.transaction(store).objectStore(store).count()); }
export async function put(db, store, value) { const tx = db.transaction(store, "readwrite"); tx.objectStore(store).put(value); return done(tx); }
export async function del(db, store, key) { const tx = db.transaction(store, "readwrite"); tx.objectStore(store).delete(key); return done(tx); }

// Customers: upsert ang active, burahin ang na-deactivate; clear = buong refresh
export async function applyCustomers(db, rows, { clear = false } = {}) {
  const tx = db.transaction("customers", "readwrite");
  const st = tx.objectStore("customers");
  if (clear) st.clear();
  for (const c of rows) {
    if (c.active === false) st.delete(c._id);
    else st.put(c);
  }
  return done(tx);
}
