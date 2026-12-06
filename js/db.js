// Minimal promise wrapper around IndexedDB.
// Stores: kv (athlete, zones, rules, strength, weeks, meta), plan (by id), logs (by id).

const DB_NAME = 'runlog';
const DB_VERSION = 1;
let dbPromise;

function openDB() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('plan')) db.createObjectStore('plan', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('logs')) db.createObjectStore('logs', { keyPath: 'id' });
      };
      req.onsuccess = () => {
        const db = req.result;
        db.onversionchange = () => db.close();
        resolve(db);
      };
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Database is blocked by another open tab.'));
    });
  }
  return dbPromise;
}

const asPromise = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const finished = (tx) =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });

export async function readAll() {
  const db = await openDB();
  const tx = db.transaction(['kv', 'plan', 'logs'], 'readonly');
  const kvStore = tx.objectStore('kv');
  const [keys, values, plan, logs] = await Promise.all([
    asPromise(kvStore.getAllKeys()),
    asPromise(kvStore.getAll()),
    asPromise(tx.objectStore('plan').getAll()),
    asPromise(tx.objectStore('logs').getAll()),
  ]);
  const kv = {};
  keys.forEach((k, i) => (kv[k] = values[i]));
  return { kv, plan, logs };
}

/** Replace everything in one transaction (used by import). */
export async function writeAll({ kv, plan, logs }) {
  const db = await openDB();
  const tx = db.transaction(['kv', 'plan', 'logs'], 'readwrite');
  const kvStore = tx.objectStore('kv');
  for (const [k, v] of Object.entries(kv)) {
    if (v === undefined) kvStore.delete(k);
    else kvStore.put(v, k);
  }
  const planStore = tx.objectStore('plan');
  planStore.clear();
  plan.forEach((p) => planStore.put(p));
  const logStore = tx.objectStore('logs');
  logStore.clear();
  logs.forEach((l) => logStore.put(l));
  return finished(tx);
}

export async function putLog(log) {
  const db = await openDB();
  const tx = db.transaction('logs', 'readwrite');
  tx.objectStore('logs').put(log);
  return finished(tx);
}

export async function deleteLog(id) {
  const db = await openDB();
  const tx = db.transaction('logs', 'readwrite');
  tx.objectStore('logs').delete(id);
  return finished(tx);
}

export async function putKV(key, value) {
  const db = await openDB();
  const tx = db.transaction('kv', 'readwrite');
  tx.objectStore('kv').put(value, key);
  return finished(tx);
}

export async function clearAll() {
  const db = await openDB();
  const tx = db.transaction(['kv', 'plan', 'logs'], 'readwrite');
  ['kv', 'plan', 'logs'].forEach((s) => tx.objectStore(s).clear());
  return finished(tx);
}
