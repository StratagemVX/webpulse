export interface SwCacheStats {
  entries: number;
  bytes: number;
  urls: Array<{ cache: string; url: string }>;
}

class ServiceWorkerBridge {
  private registration: ServiceWorkerRegistration | null = null;
  private state: string = 'unregistered';

  public async register(): Promise<{ registered: boolean; state: string }> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      this.state = 'unsupported';
      return { registered: false, state: this.state };
    }

    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      this.registration = reg;
      const worker = reg.active || reg.waiting || reg.installing;
      this.state = worker ? worker.state : 'registered';

      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (installing) {
          installing.addEventListener('statechange', () => {
            this.state = installing.state;
          });
        }
      });

      return { registered: true, state: this.state };
    } catch {
      this.state = 'failed';
      return { registered: false, state: this.state };
    }
  }

  public getStatus(): { registered: boolean; state: string } {
    const active = this.registration?.active || navigator.serviceWorker?.controller;
    return {
      registered: Boolean(this.registration),
      state: active ? active.state : this.state,
    };
  }

  private async sendMessage<T>(payload: Record<string, unknown>): Promise<T | null> {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
    try {
      const reg = this.registration ?? (await navigator.serviceWorker.ready);
      const target = reg.active || navigator.serviceWorker.controller;
      if (!target) return null;

      return await new Promise<T | null>((resolve) => {
        const channel = new MessageChannel();
        const timer = setTimeout(() => resolve(null), 2500);
        channel.port1.onmessage = (event) => {
          clearTimeout(timer);
          resolve(event.data as T);
        };
        target.postMessage(payload, [channel.port2]);
      });
    } catch {
      return null;
    }
  }

  public async getCacheStats(): Promise<SwCacheStats> {
    const res = await this.sendMessage<{ ok: boolean; stats: SwCacheStats }>({ type: 'GET_CACHE_STATS' });
    return res?.stats ?? { entries: 0, bytes: 0, urls: [] };
  }

  public async clearCaches(): Promise<SwCacheStats> {
    const res = await this.sendMessage<{ ok: boolean; stats: SwCacheStats }>({ type: 'CLEAR_CACHES' });
    return res?.stats ?? { entries: 0, bytes: 0, urls: [] };
  }

  public async precacheUrls(urls: string[]): Promise<{ warmed: number; stats: SwCacheStats }> {
    const res = await this.sendMessage<{ ok: boolean; warmed: number; stats: SwCacheStats }>({
      type: 'PRECACHE_URLS',
      urls,
    });
    return {
      warmed: res?.warmed ?? 0,
      stats: res?.stats ?? { entries: 0, bytes: 0, urls: [] },
    };
  }
}

export const swBridge = new ServiceWorkerBridge();
