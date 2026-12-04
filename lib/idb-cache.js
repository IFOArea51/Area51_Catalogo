const DB_NAME = 'area51_catalog_db';
const DB_VERSION = 1;
const STORE_SECTIONS = 'sections';
const STORE_META = 'meta';

function openDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SECTIONS)) {
        db.createObjectStore(STORE_SECTIONS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB error'));
  });
}

async function idbGet(storeName, key) {
  try {
    const db = await openDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbPut(storeName, value) {
  try {
    const db = await openDb();
    await new Promise((resolve) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore storage errors gracefully.
  }
}

export function getCachedSection(sectionId) {
  return idbGet(STORE_SECTIONS, sectionId);
}

export function saveCachedSection(sectionId, data) {
  return idbPut(STORE_SECTIONS, {
    id: sectionId,
    rev: String(data.rev || ''),
    total: Number(data.total || 0),
    topId: String(data.topId || ''),
    items: Array.isArray(data.items) ? data.items : [],
    updatedAt: Date.now(),
  });
}

export function getCachedManifest() {
  return idbGet(STORE_META, 'manifest');
}

export function saveCachedManifest(manifest) {
  return idbPut(STORE_META, {
    id: 'manifest',
    rev: String(manifest.rev || ''),
    sections: Array.isArray(manifest.sections) ? manifest.sections : [],
    updatedAt: Date.now(),
  });
}
