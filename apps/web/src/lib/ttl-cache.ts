/**
 * Bounded per-isolate TTL cache with in-flight promise deduplication.
 *
 * Designed for Cloudflare Workers isolates serving read-mostly catalog data:
 * - Concurrent cold requests for the same key share one upstream DB query.
 * - Rejections or values rejected by `shouldCache` are evicted immediately so
 *   transient outages or empty fallbacks are never pinned in memory.
 * - Evicts the oldest entry when `maxEntries` is exceeded to keep Worker RAM flat.
 */
export interface TtlCacheOptions<V> {
  ttlMs: number;
  maxEntries?: number;
  /** Optional predicate; when it returns false, the resolved value is not retained after completion. */
  shouldCache?: (value: V) => boolean;
}

interface CacheEntry<V> {
  promise: Promise<V>;
  expiresAt: number;
}

export class TtlCache<V> {
  private readonly entries = new Map<string, CacheEntry<V>>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;
  private readonly shouldCache: ((value: V) => boolean) | undefined;

  constructor(options: TtlCacheOptions<V>) {
    this.ttlMs = options.ttlMs;
    this.maxEntries = Math.max(1, options.maxEntries ?? 64);
    this.shouldCache = options.shouldCache;
  }

  getOrLoad(key: string, load: () => Promise<V>, now = Date.now()): Promise<V> {
    const existing = this.entries.get(key);
    if (existing && now < existing.expiresAt) {
      return existing.promise;
    }
    if (existing) this.entries.delete(key);

    const promise = load().then(
      (value) => {
        if (this.shouldCache && !this.shouldCache(value)) {
          if (this.entries.get(key)?.promise === promise) this.entries.delete(key);
        }
        return value;
      },
      (error) => {
        if (this.entries.get(key)?.promise === promise) this.entries.delete(key);
        throw error;
      },
    );

    if (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
    }
    this.entries.set(key, { promise, expiresAt: now + this.ttlMs });
    return promise;
  }

  clear(): void {
    this.entries.clear();
  }
}
