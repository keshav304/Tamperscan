/**
 * IndexedDB Cache — §11.3
 *
 * Caches OCR models, WASM binaries, and scan results in IndexedDB.
 * Used for:
 * - Tesseract OCR trained data (~15 MB)
 * - TensorFlow.js model weights (~5 MB)
 * - Scan result cache (keyed by file hash)
 */

const DB_NAME = 'tamperscan-cache';
const DB_VERSION = 1;

const STORES = {
  models: 'models',
  results: 'results',
} as const;

const MAX_CACHED_RESULTS = 20;

let cachedDb: IDBDatabase | null = null;

function openDB(): Promise<IDBDatabase> {
  if (cachedDb) return Promise.resolve(cachedDb);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.models)) {
        db.createObjectStore(STORES.models, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORES.results)) {
        const store = db.createObjectStore(STORES.results, { keyPath: 'fileHash' });
        store.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };

    request.onsuccess = () => {
      cachedDb = request.result;
      cachedDb.onclose = () => { cachedDb = null; };
      resolve(cachedDb);
    };
    request.onerror = () => reject(request.error);
  });
}

export function closeDB(): void {
  if (cachedDb) {
    cachedDb.close();
    cachedDb = null;
  }
}

/** Store a model or library binary in the cache */
export async function cacheModel(key: string, data: ArrayBuffer, version: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORES.models, 'readwrite');
    tx.objectStore(STORES.models).put({ key, data, version, timestamp: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** Retrieve a cached model/library binary */
export async function getCachedModel(key: string, version: string): Promise<ArrayBuffer | null> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORES.models, 'readonly');
      const request = tx.objectStore(STORES.models).get(key);
      request.onsuccess = () => {
        const result = request.result as { data: ArrayBuffer; version: string } | undefined;
        if (result && result.version === version) {
          resolve(result.data);
        } else {
          resolve(null);
        }
      };
      request.onerror = () => reject(request.error);
    });
  } catch {
    return null;
  }
}

export interface CachedScanResult {
  fileHash: string;
  scanId: string;
  timestamp: number;
  profile: string;
  tamperScore: number;
  findingsCount: number;
}

/** Cache a scan result keyed by file hash */
export async function cacheScanResult(result: CachedScanResult): Promise<void> {
  try {
    const db = await openDB();

    // Enforce LRU limit
    const tx = db.transaction(STORES.results, 'readwrite');
    const store = tx.objectStore(STORES.results);
    const index = store.index('timestamp');
    const allResults: CachedScanResult[] = [];

    await new Promise<void>((resolve, reject) => {
      const request = index.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor) {
          allResults.push(cursor.value as CachedScanResult);
          cursor.continue();
        } else {
          resolve();
        }
      };
      request.onerror = () => reject(request.error);
    });

    // Remove oldest if over limit
    if (allResults.length >= MAX_CACHED_RESULTS) {
      allResults.sort((a, b) => a.timestamp - b.timestamp);
      const toRemove = allResults.slice(0, allResults.length - MAX_CACHED_RESULTS + 1);
      for (const old of toRemove) {
        store.delete(old.fileHash);
      }
    }

    store.put(result);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Cache failure is non-critical
  }
}

/** Check if a scan result exists for the given file hash */
export async function getCachedScanResult(fileHash: string): Promise<CachedScanResult | null> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORES.results, 'readonly');
      const request = tx.objectStore(STORES.results).get(fileHash);
      request.onsuccess = () => {
        resolve((request.result as CachedScanResult | undefined) ?? null);
      };
      request.onerror = () => reject(request.error);
    });
  } catch {
    return null;
  }
}

/** Check if IndexedDB is available */
export function isIndexedDBAvailable(): boolean {
  return 'indexedDB' in globalThis;
}
