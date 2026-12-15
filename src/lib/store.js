/**
 * Local storage for captured images, in IndexedDB.
 * Images never leave the browser; old captures are pruned automatically.
 */
const DB_NAME = 'opensnap';
const STORE = 'captures';
const KEEP_MS = 24 * 60 * 60 * 1000;

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const result = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(result?.result ?? result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Save a capture and return its id. */
export async function putCapture(record) {
  const id = record.id || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  await run('readwrite', (s) => s.put({ ...record, id, createdAt: Date.now() }));
  return id;
}

export function getCapture(id) {
  return run('readonly', (s) => s.get(id));
}

/** Delete captures older than a day. */
export async function pruneCaptures(now = Date.now()) {
  const db = await open();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const req = tx.objectStore(STORE).openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor) return;
        if (now - (cursor.value.createdAt || 0) > KEEP_MS) cursor.delete();
        cursor.continue();
      };
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** Merge fields into an existing capture, such as the annotation document. */
export async function updateCapture(id, fields) {
  const db = await open();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const s = tx.objectStore(STORE);
      const req = s.get(id);
      req.onsuccess = () => {
        if (req.result) s.put({ ...req.result, ...fields });
      };
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
