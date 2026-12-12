import { useCallback, useEffect, useRef, useState } from 'react';
import { ExternalLink, RefreshCw, Store, X } from 'lucide-react';
import { apiHeaders, auth } from '../firebase';
import type { GiftLinksResponse, MarketplaceListing } from '../types';
import { alertClass, btn, eyebrowClass } from '../ui';

// v3: entries saved before the stricter photo matching are dropped.
const MARKETPLACE_CACHE_KEY = 'santa_marketplace_cache_v3';

try {
  window.localStorage.removeItem('santa_marketplace_cache_v2');
} catch {
  // Storage unavailable: nothing to clean up.
}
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

// Words that say nothing about which product it is.
const STOP_WORDS = new Set([
  'and', 'the', 'for', 'with', 'from', 'your', 'you', 'set', 'kit', 'pack', 'gift', 'gifts',
  'new', 'one', 'two', 'per', 'via', 'mini', 'large', 'small', 'premium', 'personalised',
  'personalized', 'custom',
]);

/** Distinct key words of a title, lowercased, plural "s" dropped. */
function keyWords(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));
  return new Set(words);
}

/** Share of the gift's key words that appear in a listing title (0 to 1). */
export function titleMatchScore(giftTitle: string, listingTitle: string): number {
  const giftWords = keyWords(giftTitle);
  if (giftWords.size === 0) return 0;
  const listingWords = keyWords(listingTitle);
  let matches = 0;
  for (const w of giftWords) if (listingWords.has(w)) matches += 1;
  return matches / giftWords.size;
}

/** A listing's photo counts as the gift's only if its title shares at least half the key words. */
const PHOTO_MATCH_THRESHOLD = 0.5;

/** Best-matching listing photo for a gift, or null so the card shows the present icon. */
export function pickGiftPhoto(listings: MarketplaceListing[] | undefined, giftTitle: string): string | null {
  if (!listings || listings.length === 0) return null;
  let best: { url: string; score: number } | null = null;
  for (const item of listings) {
    if (!isSafeExternalUrl(item.thumbnail)) continue;
    const score = titleMatchScore(giftTitle, item.title);
    if (score >= PHOTO_MATCH_THRESHOLD && (!best || score > best.score)) {
      best = { url: item.thumbnail, score };
    }
  }
  return best?.url ?? null;
}

export function getCachedThumbnailForGift(
  cache: Record<string, MarketplaceListing[]>,
  giftTitle: string
): string | null {
  return pickGiftPhoto(cache[giftTitle.trim().toLowerCase()], giftTitle);
}

/** The photo to show: the one stored on the gift (never searched again), else the best cached shop match. */
export function giftPhoto(
  gift: { title: string; photoUrl?: string },
  cache: Record<string, MarketplaceListing[]>
): string | null {
  return gift.photoUrl ?? getCachedThumbnailForGift(cache, gift.title);
}

/** True while a background search is looking for a gift's photo. */
export function isGiftPhotoLoading(
  gift: { title: string; photoUrl?: string },
  prefetchingKeys: Record<string, boolean>
): boolean {
  return !gift.photoUrl && Boolean(prefetchingKeys[gift.title.trim().toLowerCase()]);
}

export type MarketplaceSearch = ReturnType<typeof useMarketplaceSearch>;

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
    <div aria-label={`Marketplace links for ${giftTitle}`} className="text-ink">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Store className="w-4 h-4 shrink-0 text-candy" aria-hidden="true" />
          <span className={`${eyebrowClass} text-[13px] text-candy`}>Find it in the shops</span>
          {!isLoading && isCached && listings && listings.length > 0 && (
            <span className="whitespace-nowrap text-[13px] text-ink-muted">· Cached</span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            disabled={isLoading}
            onClick={onRefresh}
            aria-label="Refresh marketplace results"
            className={btn('outline', 'sm')}
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close marketplace links"
            className="flex h-9 w-9 items-center justify-center rounded-lg border-2 border-paper-line text-ink-soft transition-colors hover:bg-paper-2 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {isLoading && (
        <div className="space-y-2.5">
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="flex animate-pulse items-center justify-between gap-3 rounded-2xl border-2 border-paper-line bg-white px-3 py-3"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <div className="h-14 w-14 shrink-0 rounded-xl bg-paper-2" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-3/4 rounded bg-paper-2" />
                  <div className="h-3 w-1/2 rounded bg-paper-2" />
                </div>
              </div>
              <div className="h-9 w-20 shrink-0 rounded-full bg-paper-2" />
            </div>
          ))}
        </div>
      )}

      {!isLoading && error && (
        <div role="alert" className={alertClass}>
          {error}
        </div>
      )}

      {!isLoading && !error && listings && listings.length === 0 && (
        <p className="rounded-xl bg-paper-2 px-4 py-3 text-[15px] text-ink-soft">
          No live marketplace matches came back for “{giftTitle}”. Try refreshing or searching with a
          shorter product name.
        </p>
      )}

      {!isLoading && !error && listings && listings.length > 0 && (
        <ul className="space-y-2.5">
          {listings.map((item, idx) => {
            if (!isSafeExternalUrl(item.url)) return null;
            const thumbOk = isSafeExternalUrl(item.thumbnail) && !failedImages[item.url];
            const overBudget =
              maxPriceEur !== undefined && item.extractedPrice !== null && item.extractedPrice > maxPriceEur;

            return (
              <li
                key={`${item.url}-${idx}`}
                className="flex items-center justify-between gap-3 rounded-2xl border-2 border-paper-line bg-white px-3 py-2.5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {thumbOk ? (
                    <img
                      src={item.thumbnail!}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages((prev) => ({ ...prev, [item.url]: true }))}
                      className="h-14 w-14 shrink-0 rounded-xl border-2 border-paper-line bg-white object-cover"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-holly text-paper"
                    >
                      <Store className="w-6 h-6" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-semibold">{item.title}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-ink-soft">
                      <span className="font-semibold text-ink">{item.source}</span>
                      {item.rating !== null && (
                        <span className="font-bold tabular-nums text-gold-ink">
                          ★ {item.rating.toFixed(1)}
                          {item.reviews !== null ? ` (${item.reviews})` : ''}
                        </span>
                      )}
                      {item.delivery && <span className="max-w-[180px] truncate">{item.delivery}</span>}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  {item.priceText && (
                    <span
                      className={`font-display text-lg leading-none tabular-nums ${
                        overBudget ? 'text-candy-dark underline decoration-wavy' : 'text-candy'
                      }`}
                      title={overBudget ? 'Over budget' : undefined}
                    >
                      {item.priceText}
                      {overBudget && <span className="sr-only"> (over budget)</span>}
                    </span>
                  )}
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-candy px-3.5 text-sm font-bold text-white transition-colors hover:bg-candy-dark"
                  >
                    <span>Visit</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
