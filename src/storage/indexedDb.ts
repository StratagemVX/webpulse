import type {
  BenchmarkRun,
  CompressionMode,
  MediaQualityTier,
  QueuedRequest,
  TelemetrySample,
  WorkspaceRecord,
} from '../types/webpulse';

const DB_NAME = 'webpulse-db';
const DB_VERSION = 1;

export interface CachedFeedEntry {
  key: string;
  mode: CompressionMode;
  version: number;
  records: WorkspaceRecord[];
  bytes: number;
  cachedAt: number;
}

export interface CachedMediaEntry {
  cacheKey: string; // `${assetId}:${tier}`
  assetId: string;
  tier: MediaQualityTier;
  svgText: string;
  bytes: number;
  width: number;
  height: number;
  cachedAt: number;
}

export interface PrefetchedBundleEntry {
  key: string;
  version: number;
  records: WorkspaceRecord[];
  assetsToWarm: string[];
  bytes: number;
  prefetchedAt: number;
}

const STORES = {
  telemetry: 'telemetry',
  requestQueue: 'requestQueue',
  apiCache: 'apiCache',
  mediaCache: 'mediaCache',
  prefetchCache: 'prefetchCache',
  benchmarks: 'benchmarks',
} as const;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable in this environment'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORES.telemetry)) {
        db.createObjectStore(STORES.telemetry, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.requestQueue)) {
        db.createObjectStore(STORES.requestQueue, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.apiCache)) {
        db.createObjectStore(STORES.apiCache, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORES.mediaCache)) {
        db.createObjectStore(STORES.mediaCache, { keyPath: 'cacheKey' });
      }
      if (!db.objectStoreNames.contains(STORES.prefetchCache)) {
        db.createObjectStore(STORES.prefetchCache, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORES.benchmarks)) {
        db.createObjectStore(STORES.benchmarks, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB'));
  });
  return dbPromise;
}

async function withStore<T>(
  storeName: string,
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let resultValue: T;

    tx.oncomplete = () => resolve(resultValue);
    tx.onerror = () => reject(tx.error ?? new Error(`IndexedDB transaction error on ${storeName}`));

    try {
      const req = fn(store);
      req.onsuccess = () => {
        resultValue = req.result;
      };
    } catch (err) {
      reject(err);
    }
  });
}

export const idbStorage = {
  async saveTelemetrySample(sample: TelemetrySample): Promise<void> {
    try {
      await withStore(STORES.telemetry, 'readwrite', (store) => store.put(sample));
      // Trim older telemetry samples beyond 180 entries
      const all = await this.getTelemetryHistory(220);
      if (all.length > 180) {
        const toDelete = all.slice(0, all.length - 180);
        const db = await openDb();
        const tx = db.transaction(STORES.telemetry, 'readwrite');
        const store = tx.objectStore(STORES.telemetry);
        for (const item of toDelete) {
          store.delete(item.id);
        }
      }
    } catch {
      // Non-fatal in private browsing / restricted environments
    }
  },

  async getTelemetryHistory(limit = 60): Promise<TelemetrySample[]> {
    try {
      const items = await withStore<TelemetrySample[]>(STORES.telemetry, 'readonly', (store) => store.getAll());
      return items.sort((a, b) => a.timestamp - b.timestamp).slice(-limit);
    } catch {
      return [];
    }
  },

  async clearTelemetry(): Promise<void> {
    try {
      await withStore(STORES.telemetry, 'readwrite', (store) => store.clear());
    } catch {
      // ignore
    }
  },

  async upsertQueuedRequest(item: QueuedRequest): Promise<void> {
    await withStore(STORES.requestQueue, 'readwrite', (store) => store.put(item));
  },

  async deleteQueuedRequest(id: string): Promise<void> {
    await withStore(STORES.requestQueue, 'readwrite', (store) => store.delete(id));
  },

  async getQueuedRequests(): Promise<QueuedRequest[]> {
    try {
      const items = await withStore<QueuedRequest[]>(STORES.requestQueue, 'readonly', (store) => store.getAll());
      return items.sort((a, b) => a.createdAt - b.createdAt);
    } catch {
      return [];
    }
  },

  async clearQueuedRequests(): Promise<void> {
    await withStore(STORES.requestQueue, 'readwrite', (store) => store.clear());
  },

  async saveApiCache(entry: CachedFeedEntry): Promise<void> {
    try {
      await withStore(STORES.apiCache, 'readwrite', (store) => store.put(entry));
    } catch {
      // ignore
    }
  },

  async getApiCache(key = 'workspace-feed'): Promise<CachedFeedEntry | null> {
    try {
      const res = await withStore<CachedFeedEntry | undefined>(STORES.apiCache, 'readonly', (store) => store.get(key));
      return res ?? null;
    } catch {
      return null;
    }
  },

  async getAllApiCache(): Promise<CachedFeedEntry[]> {
    try {
      return await withStore<CachedFeedEntry[]>(STORES.apiCache, 'readonly', (store) => store.getAll());
    } catch {
      return [];
    }
  },

  async saveMediaCache(entry: CachedMediaEntry): Promise<void> {
    try {
      await withStore(STORES.mediaCache, 'readwrite', (store) => store.put(entry));
    } catch {
      // ignore
    }
  },

  async getMediaCache(assetId: string, tier: MediaQualityTier): Promise<CachedMediaEntry | null> {
    try {
      const res = await withStore<CachedMediaEntry | undefined>(STORES.mediaCache, 'readonly', (store) =>
        store.get(`${assetId}:${tier}`)
      );
      return res ?? null;
    } catch {
      return null;
    }
  },

  async getBestCachedMedia(assetId: string): Promise<CachedMediaEntry | null> {
    try {
      const all = await withStore<CachedMediaEntry[]>(STORES.mediaCache, 'readonly', (store) => store.getAll());
      const matching = all.filter((m) => m.assetId === assetId);
      if (matching.length === 0) return null;
      const tierRank: Record<MediaQualityTier, number> = {
        ultra: 5,
        high: 4,
        medium: 3,
        low: 2,
        placeholder: 1,
      };
      matching.sort((a, b) => tierRank[b.tier] - tierRank[a.tier]);
      return matching[0];
    } catch {
      return null;
    }
  },

  async getAllMediaCache(): Promise<CachedMediaEntry[]> {
    try {
      return await withStore<CachedMediaEntry[]>(STORES.mediaCache, 'readonly', (store) => store.getAll());
    } catch {
      return [];
    }
  },

  async savePrefetchBundle(entry: PrefetchedBundleEntry): Promise<void> {
    try {
      await withStore(STORES.prefetchCache, 'readwrite', (store) => store.put(entry));
    } catch {
      // ignore
    }
  },

  async getPrefetchBundle(key = 'critical-bundle'): Promise<PrefetchedBundleEntry | null> {
    try {
      const res = await withStore<PrefetchedBundleEntry | undefined>(STORES.prefetchCache, 'readonly', (store) =>
        store.get(key)
      );
      return res ?? null;
    } catch {
      return null;
    }
  },

  async getAllPrefetchBundles(): Promise<PrefetchedBundleEntry[]> {
    try {
      return await withStore<PrefetchedBundleEntry[]>(STORES.prefetchCache, 'readonly', (store) => store.getAll());
    } catch {
      return [];
    }
  },

  async saveBenchmarkRun(run: BenchmarkRun): Promise<void> {
    try {
      await withStore(STORES.benchmarks, 'readwrite', (store) => store.put(run));
    } catch {
      // ignore
    }
  },

  async getBenchmarkRuns(): Promise<BenchmarkRun[]> {
    try {
      const runs = await withStore<BenchmarkRun[]>(STORES.benchmarks, 'readonly', (store) => store.getAll());
      return runs.sort((a, b) => b.startedAt - a.startedAt).slice(0, 15);
    } catch {
      return [];
    }
  },

  async clearAllCaches(): Promise<void> {
    await Promise.all([
      withStore(STORES.apiCache, 'readwrite', (s) => s.clear()),
      withStore(STORES.mediaCache, 'readwrite', (s) => s.clear()),
      withStore(STORES.prefetchCache, 'readwrite', (s) => s.clear()),
    ]);
  },

  async getCounts() {
    const [telemetry, queue, api, media, prefetch, benchmarks] = await Promise.all([
      this.getTelemetryHistory(300),
      this.getQueuedRequests(),
      this.getAllApiCache(),
      this.getAllMediaCache(),
      this.getAllPrefetchBundles(),
      this.getBenchmarkRuns(),
    ]);
    return {
      telemetry: telemetry.length,
      queue: queue.length,
      apiCache: api.length,
      mediaCache: media.length,
      prefetchCache: prefetch.length,
      benchmarks: benchmarks.length,
    };
  },
};
