/**
 * QuraniHub API Service
 *
 * Thin wrapper around the QuraniHub public API (https://api.quranhub.com).
 * Provides Uthmani script pages with word-level data for the Mushaf viewer.
 *
 * Pages are kept in the browser's cache (Cache Storage, ADR 0005): every page
 * once opened stays, with no expiry, since the Quran text never changes, so the
 * Mushaf opens on a weak connection or none. Adjacent pages are fetched ahead
 * for instant swiping.
 */

import type { MushafPage } from "@halaqat/types";

const QURANI_BASE_URL = "https://api.quranhub.com/v1";
/** The cache's name: a new version (a change in what is kept) drops the old one */
export const MUSHAF_CACHE = "mushaf-pages-v1";
/** Where pages were kept before (localStorage), cleared once */
const OLD_CACHE_PREFIX = "mushaf_page_";

function pageUrl(pageNumber: number): string {
  return `${QURANI_BASE_URL}/page/${pageNumber}?words=true`;
}

/** The browser's cache for Mushaf pages, or null where there is none (an insecure page, an old browser) */
let opened: Promise<Cache | null> | null = null;
function mushafCache(): Promise<Cache | null> {
  if (typeof window === "undefined" || !("caches" in window)) return Promise.resolve(null);
  opened ??= (async () => {
    try {
      dropOldCaches();
      return await caches.open(MUSHAF_CACHE);
    } catch {
      // (tried again next time: a storage error can pass)
      opened = null;
      return null;
    }
  })();
  return opened;
}

/** Earlier cache versions, and the pages once kept in localStorage (it frees room for the save keys) */
function dropOldCaches(): void {
  void caches
    .keys()
    .then((names) => Promise.all(names.filter((n) => n.startsWith("mushaf-pages-") && n !== MUSHAF_CACHE).map((n) => caches.delete(n))))
    .catch(() => undefined);
  try {
    const old: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(OLD_CACHE_PREFIX)) old.push(key);
    }
    old.forEach((key) => localStorage.removeItem(key));
  } catch {
    // (a browser that refuses localStorage kept nothing there)
  }
}

async function readFromCache(pageNumber: number): Promise<MushafPage | null> {
  try {
    const kept = await (await mushafCache())?.match(pageUrl(pageNumber));
    return kept ? ((await kept.json()) as MushafPage) : null;
  } catch {
    return null;
  }
}

async function writeToCache(pageNumber: number, page: MushafPage): Promise<void> {
  try {
    await (await mushafCache())?.put(
      pageUrl(pageNumber),
      new Response(JSON.stringify(page), { headers: { "Content-Type": "application/json" } }),
    );
  } catch {
    // (a full or refused cache: the page still shows, and is fetched again next time)
  }
}

/**
 * Fetch a single Mushaf page with word-level data from QuraniHub API
 */
export async function fetchMushafPage(pageNumber: number): Promise<MushafPage> {
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 604) {
    throw new Error(`Invalid page number: ${pageNumber}. Must be 1-604.`);
  }

  const cached = await readFromCache(pageNumber);
  if (cached) return cached;

  const response = await fetch(pageUrl(pageNumber));
  if (!response.ok) {
    throw new Error(`QuraniHub API error: ${response.status} ${response.statusText}`);
  }
  const page = ((await response.json()) as { data: MushafPage }).data;
  await writeToCache(pageNumber, page);
  return page;
}

/**
 * Pre-fetch adjacent pages for instant swiping.
 * Runs silently in the background — errors are swallowed.
 */
export function prefetchAdjacentPages(currentPage: number): void {
  for (const page of [currentPage - 1, currentPage + 1]) {
    if (page >= 1 && page <= 604) fetchMushafPage(page).catch(() => undefined);
  }
}
