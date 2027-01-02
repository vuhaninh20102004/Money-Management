/**
 * Lightweight module-level in-memory cache for instant (0ms) navigation
 * between Dashboard, Analytics, People, and Settings pages.
 * Always pairs with background revalidation (stale-while-revalidate).
 */

const cacheStore = new Map<string, unknown>();

export function getClientCache<T>(key: string): T | undefined {
  return cacheStore.get(key) as T | undefined;
}

export function setClientCache<T>(key: string, value: T): void {
  cacheStore.set(key, value);
}

export function deleteClientCacheByPrefix(prefix: string): void {
  for (const key of Array.from(cacheStore.keys())) {
    if (key.startsWith(prefix)) {
      cacheStore.delete(key);
    }
  }
}

export function clearAllClientCache(): void {
  cacheStore.clear();
}
