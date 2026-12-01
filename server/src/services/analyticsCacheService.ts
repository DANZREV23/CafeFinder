import crypto from 'crypto';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  scopeKey: string;
  cafeId?: string | null;
}

class AnalyticsCacheService {
  private store = new Map<string, CacheEntry<any>>();
  private readonly defaultTtlMs: number;
  private readonly maxEntries: number;
  private hits = 0;
  private misses = 0;

  constructor(
    defaultTtlMs = Number(process.env.BI_CACHE_TTL_MS || 5 * 60 * 1000),
    maxEntries = 500
  ) {
    this.defaultTtlMs = defaultTtlMs;
    this.maxEntries = maxEntries;
  }

  private buildScopeKey(scope: 'ADMIN' | 'OWNER', cafeId?: string | null, ownerUserId?: string): string {
    if (scope === 'ADMIN') {
      return cafeId ? `ADMIN:CAFE:${cafeId}` : 'ADMIN:PLATFORM';
    }
    return `OWNER:${ownerUserId || 'UNKNOWN'}:CAFE:${cafeId || 'NONE'}`;
  }

  buildKey(params: {
    scope: 'ADMIN' | 'OWNER';
    cafeId?: string | null;
    ownerUserId?: string;
    reportKey: string;
    queryParams: Record<string, unknown>;
  }): { cacheKey: string; scopeKey: string } {
    const scopeKey = this.buildScopeKey(params.scope, params.cafeId, params.ownerUserId);
    const sortedEntries = Object.entries(params.queryParams)
      .filter(([, v]) => v !== undefined && v !== null)
      .sort(([a], [b]) => a.localeCompare(b));
    const hash = crypto
      .createHash('sha256')
      .update(JSON.stringify({ reportKey: params.reportKey, params: sortedEntries }))
      .digest('hex')
      .slice(0, 24);
    return {
      cacheKey: `${scopeKey}::${params.reportKey}::${hash}`,
      scopeKey,
    };
  }

  get<T>(cacheKey: string): T | null {
    const entry = this.store.get(cacheKey);
    if (!entry) {
      this.misses++;
      return null;
    }
    if (Date.now() > entry.expiresAt) {
      this.store.delete(cacheKey);
      this.misses++;
      return null;
    }
    this.hits++;
    return entry.value as T;
  }

  set<T>(
    cacheKey: string,
    scopeKey: string,
    value: T,
    options?: { cafeId?: string | null; ttlMs?: number }
  ): void {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(cacheKey, {
      value,
      scopeKey,
      cafeId: options?.cafeId ?? null,
      expiresAt: Date.now() + (options?.ttlMs ?? this.defaultTtlMs),
    });
  }

  async getOrCompute<T>(
    params: {
      scope: 'ADMIN' | 'OWNER';
      cafeId?: string | null;
      ownerUserId?: string;
      reportKey: string;
      queryParams: Record<string, unknown>;
      ttlMs?: number;
      bypassCache?: boolean;
    },
    computeFn: () => Promise<T>
  ): Promise<{ data: T; cached: boolean }> {
    const { cacheKey, scopeKey } = this.buildKey(params);
    if (!params.bypassCache) {
      const existing = this.get<T>(cacheKey);
      if (existing !== null) {
        return { data: existing, cached: true };
      }
    }
    const computed = await computeFn();
    this.set(cacheKey, scopeKey, computed, {
      cafeId: params.cafeId,
      ttlMs: params.ttlMs,
    });
    return { data: computed, cached: false };
  }

  invalidateCafe(cafeId: string): number {
    let removed = 0;
    for (const [key, entry] of this.store.entries()) {
      if (entry.cafeId === cafeId || entry.scopeKey.includes(`:CAFE:${cafeId}`)) {
        this.store.delete(key);
        removed++;
      }
    }
    return removed;
  }

  invalidatePlatform(): number {
    let removed = 0;
    for (const [key, entry] of this.store.entries()) {
      if (entry.scopeKey.startsWith('ADMIN:')) {
        this.store.delete(key);
        removed++;
      }
    }
    return removed;
  }

  invalidateAll(): void {
    this.store.clear();
  }

  getStats() {
    return {
      entries: this.store.size,
      hits: this.hits,
      misses: this.misses,
    };
  }
}

export const analyticsCacheService = new AnalyticsCacheService();
