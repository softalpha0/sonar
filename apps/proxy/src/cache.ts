/**
 * Small in-memory TTL cache, one per Worker isolate.
 *
 * Why not the Cache API: `caches.default` does nothing on *.workers.dev hostnames, and we
 * deploy there. An isolate lives long enough to absorb bursts (many phones polling the same
 * pool every 3 s), which is what we need.
 */
interface Entry {
  expires: number;
  value: unknown;
}

const MAX_ENTRIES = 500;

export class TtlCache {
  private store = new Map<string, Entry>();
  private inflight = new Map<string, Promise<unknown>>();

  constructor(private now: () => number = Date.now) {}

  get<T>(key: string): T | undefined {
    const e = this.store.get(key);
    if (!e) return undefined;
    if (e.expires <= this.now()) {
      this.store.delete(key);
      return undefined;
    }
    return e.value as T;
  }

  set(key: string, value: unknown, ttlMs: number): void {
    if (this.store.size >= MAX_ENTRIES) {
      const oldest = this.store.keys().next().value;
      if (oldest !== undefined) this.store.delete(oldest);
    }
    this.store.set(key, { value, expires: this.now() + ttlMs });
  }

  /** Return the cached value or load it once, sharing the in-flight promise between callers. */
  async getOrLoad<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
    const hit = this.get<T>(key);
    if (hit !== undefined) return hit;
    const pending = this.inflight.get(key);
    if (pending) return pending as Promise<T>;
    const p = load()
      .then((v) => {
        this.set(key, v, ttlMs);
        return v;
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }

  clear(): void {
    this.store.clear();
    this.inflight.clear();
  }
}

export const cache = new TtlCache();
