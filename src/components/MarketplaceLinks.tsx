import { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, RefreshCw, Store, X } from 'lucide-react';
import { apiHeaders, auth } from '../firebase';
import type { GiftLinksResponse, MarketplaceListing } from '../types';

const MARKETPLACE_CACHE_KEY = 'santa_marketplace_cache_v2';
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const EMPTY_CACHE_TTL_MS = 15 * 60 * 1000;

interface CachedEntry {
  listings: MarketplaceListing[];
  cachedAt: number;
}

function isSafeExternalUrl(raw: string | null | undefined): raw is string {
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (host.startsWith('consent.google.') || host.startsWith('shopping.google.')) return false;
    if (/(^|\.)google\.[a-z.]+$/i.test(host) && parsed.pathname.startsWith('/search')) return false;
    return true;
  } catch {
    return false;
  }
}

function readPersistentMarketplaceCache(): Record<string, MarketplaceListing[]> {
  try {
    const raw = window.localStorage.getItem(MARKETPLACE_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CachedEntry>;
    if (!parsed || typeof parsed !== 'object') return {};

    const now = Date.now();
    const valid: Record<string, MarketplaceListing[]> = {};
    for (const [key, entry] of Object.entries(parsed)) {
      if (!entry || !Array.isArray(entry.listings) || typeof entry.cachedAt !== 'number') continue;
      const ttl = entry.listings.length > 0 ? CACHE_TTL_MS : EMPTY_CACHE_TTL_MS;
      if (now - entry.cachedAt < ttl) {
        valid[key] = entry.listings;
      }
    }
    return valid;
  } catch {
    return {};
  }
}

function writePersistentMarketplaceCache(
  key: string,
  listings: MarketplaceListing[]
) {
  try {
    const raw = window.localStorage.getItem(MARKETPLACE_CACHE_KEY);
    const parsed: Record<string, CachedEntry> = raw ? (JSON.parse(raw) as Record<string, CachedEntry>) : {};
    const next: Record<string, CachedEntry> = {
      ...(parsed && typeof parsed === 'object' ? parsed : {}),
      [key]: { listings, cachedAt: Date.now() },
    };

    // Keep cache bounded to 100 most recent items
    const entries = Object.entries(next).sort((a, b) => b[1].cachedAt - a[1].cachedAt).slice(0, 100);
    window.localStorage.setItem(MARKETPLACE_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota errors
  }
}

function tokenizeTitle(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
}

export function getCachedThumbnailForGift(
  cache: Record<string, MarketplaceListing[]>,
  giftTitle: string
): string | null {
  const normalized = giftTitle.trim().toLowerCase();
  const list = cache[normalized];
  if (!list || list.length === 0) return null;

  const withThumb = list.filter((item) => isSafeExternalUrl(item.thumbnail));
  if (withThumb.length === 0) return null;

  const queryWords = new Set(tokenizeTitle(giftTitle));
  if (queryWords.size === 0) {
    return withThumb[0].thumbnail ?? null;
  }

  let bestItem = withThumb[0];
  let bestScore = -1;

  for (const item of withThumb) {
    const itemWords = tokenizeTitle(item.title);
    let matches = 0;
    for (const w of itemWords) {
      if (queryWords.has(w)) matches += 1;
    }
    const score = matches / Math.max(1, queryWords.size);
    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  return bestItem.thumbnail ?? null;
}

export function useMarketplaceSearch() {
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [cache, setCache] = useState<Record<string, MarketplaceListing[]>>(() =>
    readPersistentMarketplaceCache()
  );
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [prefetchingKeys, setPrefetchingKeys] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [servedFromCache, setServedFromCache] = useState<Record<string, boolean>>({});
  const cacheRef = useRef(cache);
  const attemptedRef = useRef<Set<string>>(new Set());
  const inFlightRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    cacheRef.current = cache;
  }, [cache]);

  const fetchLinks = useCallback(
    async (key: string, title: string, maxPriceEur?: number, forceRefresh = false) => {
      const normalized = title.trim().toLowerCase();
      setLoadingKey(key);
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });

      try {
        const response = await fetch('/api/gift-links', {
          method: 'POST',
          headers: await apiHeaders(),
          body: JSON.stringify({
            query: title,
            maxPriceEur,
            forceRefresh,
          }),
        });

        const payload = (await response.json()) as Partial<GiftLinksResponse> & {
          error?: string;
          cached?: boolean;
        };
        if (!response.ok) {
          throw new Error(payload.error || 'Could not search marketplaces right now.');
        }

        const listings = Array.isArray(payload.listings) ? payload.listings : [];
        writePersistentMarketplaceCache(normalized, listings);
        setCache((prev) => ({ ...prev, [normalized]: listings }));
        setServedFromCache((prev) => ({ ...prev, [key]: Boolean(payload.cached) }));
      } catch (err: unknown) {
        const msg =
          err instanceof Error ? err.message : 'Could not fetch marketplace links right now.';
        setErrors((prev) => ({ ...prev, [key]: msg }));
      } finally {
        setLoadingKey((curr) => (curr === key ? null : curr));
      }
    },
    []
  );

  const prefetchItems = useCallback(
    async (items: Array<{ title: string; maxPriceEur?: number }>) => {
      const persisted = readPersistentMarketplaceCache();
      const hydrated: Record<string, MarketplaceListing[]> = {};
      const toFetch: Array<{ normalized: string; title: string; maxPriceEur?: number }> = [];

      for (const item of items) {
        const cleanTitle = item.title.trim();
        if (!cleanTitle) continue;
        const normalized = cleanTitle.toLowerCase();

        if (persisted[normalized]) {
          if (!cacheRef.current[normalized]) {
            hydrated[normalized] = persisted[normalized];
          }
          continue;
        }
        if (
          cacheRef.current[normalized] ||
          inFlightRef.current.has(normalized) ||
          attemptedRef.current.has(normalized)
        ) {
          continue;
        }
        toFetch.push({ normalized, title: cleanTitle, maxPriceEur: item.maxPriceEur });
      }

      if (Object.keys(hydrated).length > 0) {
        setCache((prev) => ({ ...hydrated, ...prev }));
      }

      // Guests only see cached listings; live searches need a signed-in user.
      if (toFetch.length === 0 || !auth.currentUser) return;

      for (const entry of toFetch) {
        inFlightRef.current.add(entry.normalized);
        attemptedRef.current.add(entry.normalized);
      }

      setPrefetchingKeys((prev) => {
        const next = { ...prev };
        for (const entry of toFetch) next[entry.normalized] = true;
        return next;
      });

      await Promise.allSettled(
        toFetch.map(async (entry) => {
          try {
            const response = await fetch('/api/gift-links', {
              method: 'POST',
              headers: await apiHeaders(),
              body: JSON.stringify({
                query: entry.title,
                maxPriceEur: entry.maxPriceEur,
                forceRefresh: false,
              }),
            });
            if (!response.ok) return;
            const payload = (await response.json()) as Partial<GiftLinksResponse>;
            const listings = Array.isArray(payload.listings) ? payload.listings : [];
            writePersistentMarketplaceCache(entry.normalized, listings);
            setCache((prev) => ({ ...prev, [entry.normalized]: listings }));
          } catch {
            // Silently ignore background thumbnail prefetch failures; fallback card remains visible
          } finally {
            inFlightRef.current.delete(entry.normalized);
            setPrefetchingKeys((prev) => {
              if (!prev[entry.normalized]) return prev;
              const next = { ...prev };
              delete next[entry.normalized];
              return next;
            });
          }
        })
      );
    },
    []
  );

  const toggleSearch = useCallback(
    (key: string, title: string, maxPriceEur?: number) => {
      if (activeKey === key) {
        setActiveKey(null);
        return;
      }
      setActiveKey(key);
      const normalized = title.trim().toLowerCase();
      const persisted = readPersistentMarketplaceCache();
      if (persisted[normalized]) {
        setCache((prev) => (prev[normalized] ? prev : { ...prev, [normalized]: persisted[normalized] }));
        setServedFromCache((prev) => ({ ...prev, [key]: true }));
        return;
      }
      if (cache[normalized]) {
        setServedFromCache((prev) => ({ ...prev, [key]: true }));
        return;
      }
      void fetchLinks(key, title, maxPriceEur, false);
    },
    [activeKey, cache, fetchLinks]
  );

  const refreshSearch = useCallback(
    (key: string, title: string, maxPriceEur?: number) => {
      setActiveKey(key);
      void fetchLinks(key, title, maxPriceEur, true);
    },
    [fetchLinks]
  );

  const closeSearch = useCallback(() => {
    setActiveKey(null);
  }, []);

  return {
    activeKey,
    cache,
    loadingKey,
    prefetchingKeys,
    errors,
    servedFromCache,
    prefetchItems,
    toggleSearch,
    refreshSearch,
    closeSearch,
  };
}

interface MarketplaceLinksProps {
  giftTitle: string;
  maxPriceEur?: number;
  listings?: MarketplaceListing[];
  isLoading: boolean;
  isCached?: boolean;
  error: string | null;
  onRefresh: () => void;
  onClose: () => void;
}

export function MarketplaceLinks({
  giftTitle,
  maxPriceEur,
  listings,
  isLoading,
  isCached = false,
  error,
  onRefresh,
  onClose,
}: MarketplaceLinksProps) {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  return (
    <div
      aria-label={`Marketplace links for ${giftTitle}`}
      className="mt-4 pt-4 border-t border-[#EEE8DF]"
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 min-w-0">
          <Store className="w-3.5 h-3.5 text-[#A61C24] shrink-0" aria-hidden="true" />
          <span className="text-xs font-semibold text-[#16302B] truncate">
            Where to buy online
          </span>
          {!isLoading && isCached && listings && listings.length > 0 && (
            <span className="text-[11px] text-[#6C7A74] whitespace-nowrap">· Cached</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={isLoading}
            onClick={onRefresh}
            aria-label="Refresh marketplace results"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[#D9D1C5] bg-white hover:bg-[#F3EFE9] disabled:opacity-50 text-xs font-medium text-[#16302B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close marketplace links"
            className="p-1 rounded-lg text-[#5B6B65] hover:text-[#16302B] hover:bg-[#FAF8F5] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {isLoading && (
        <div className="space-y-2.5">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="flex items-center justify-between gap-3 rounded-xl bg-[#FAF8F5] px-3 py-2.5 animate-pulse"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-lg bg-[#E9E3D8] shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <div className="h-3.5 w-3/4 bg-[#E9E3D8] rounded" />
                  <div className="h-3 w-1/2 bg-[#F0EAE0] rounded" />
                </div>
              </div>
              <div className="h-7 w-20 bg-[#E9E3D8] rounded-lg shrink-0" />
            </div>
          ))}
        </div>
      )}

      {!isLoading && error && (
        <div
          role="alert"
          className="rounded-xl border border-[#E7B5B8] bg-[#FDF2F2] px-3.5 py-2.5 text-xs text-[#8B151C] leading-relaxed"
        >
          {error}
        </div>
      )}

      {!isLoading && !error && listings && listings.length === 0 && (
        <p className="rounded-xl bg-[#FAF8F5] px-3.5 py-3 text-xs text-[#5B6B65]">
          No live marketplace matches came back for “{giftTitle}”. Try refreshing or searching with a
          shorter product name.
        </p>
      )}

      {!isLoading && !error && listings && listings.length > 0 && (
        <ul className="divide-y divide-[#EFEAE2] rounded-xl bg-[#FAF8F5] border border-[#E6DFD5] px-3.5">
          {listings.map((item, idx) => {
            if (!isSafeExternalUrl(item.url)) return null;
            const thumbOk = isSafeExternalUrl(item.thumbnail) && !failedImages[item.url];
            const overBudget =
              maxPriceEur !== undefined &&
              item.extractedPrice !== null &&
              item.extractedPrice > maxPriceEur;

            return (
              <li
                key={`${item.url}-${idx}`}
                className="py-2.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  {thumbOk ? (
                    <img
                      src={item.thumbnail!}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({
                          ...prev,
                          [item.url]: true,
                        }))
                      }
                      className="w-10 h-10 rounded-lg object-cover bg-white border border-[#E6DFD5] shrink-0"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="w-10 h-10 rounded-lg bg-white border border-[#E6DFD5] flex items-center justify-center text-[#6C7A74] shrink-0"
                    >
                      <Store className="w-4 h-4" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[#16302B] truncate">
                      {item.title}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#5B6B65]">
                      <span className="font-medium text-[#16302B]">{item.source}</span>
                      {item.priceText && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-mono font-semibold tabular-nums ${
                              overBudget ? 'text-[#B91C1C]' : 'text-[#16302B]'
                            }`}
                          >
                            {item.priceText}
                          </span>
                        </>
                      )}
                      {item.rating !== null && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {item.rating.toFixed(1)}★
                            {item.reviews !== null ? ` (${item.reviews})` : ''}
                          </span>
                        </>
                      )}
                      {item.delivery && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[160px]">{item.delivery}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D9D1C5] bg-white hover:bg-[#16302B] hover:text-white hover:border-[#16302B] text-xs font-semibold text-[#16302B] transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Visit</span>
                  <ExternalLink className="w-3 h-3" aria-hidden="true" />
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
