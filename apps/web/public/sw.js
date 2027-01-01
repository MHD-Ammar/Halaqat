/**
 * Halaqat's service worker: the student's reminder (push) and, in a built app,
 * its own files and pages kept for a weak connection (ADR 0005). Registered as
 * /sw.js?build=<the build's id>; in development it keeps nothing. A new build
 * comes with a new address, so a new worker starts and drops the earlier
 * build's copies (their pages point at files the server no longer has).
 */

const BUILD = new URL(self.location.href).searchParams.get('build');
const FILES_CACHE = `halaqat-files-${BUILD}`;
const PAGES_CACHE = `halaqat-pages-${BUILD}`;
/** The most screens kept for a build (its files are as many as the build has) */
const MOST_PAGES = 100;
/** How long a page the device opened before waits for the network before the kept copy opens */
const NETWORK_WAIT_MS = 4000;
/** Where the screens kept are listed, the last one used first */
const USED = '/__halaqat-screens-used';
/** When a copy was kept */
const KEPT_AT = 'x-halaqat-kept-at';
/** Goes up on signing out: a copy a save began before it isn't kept */
let generation = 0;
/** Until when the network just gave no answer: the next screen opens its kept copy at once */
let silentUntil = 0;
/** Screens whose copy is being kept now (how many times), so a second look doesn't download them again */
const keeping = new Map();
/** (a save from before a sign-out isn't kept, so it doesn't count for the person signed in now) */
function keepingKey(pathname, startedIn) {
  return `${startedIn}|${pathname}`;
}
function startKeeping(key) {
  keeping.set(key, (keeping.get(key) ?? 0) + 1);
}
function doneKeeping(key) {
  const left = (keeping.get(key) ?? 1) - 1;
  if (left > 0) keeping.set(key, left);
  else keeping.delete(key);
}
/** The screen the page last said it shows: when its copy comes in, it goes first */
let shownNow = null;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // (the Mushaf's own cache belongs to the pages' code, and stays)
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith('halaqat-') && (!BUILD || (name !== FILES_CACHE && name !== PAGES_CACHE)))
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

/**
 * A screen worth keeping: one of the app's own screens, not the landing page,
 * the sign-in and sign-up pages (the server sends a signed-in user on from
 * them) or a parent's page (its address holds the secret link).
 */
function keptScreen(pathname) {
  return /^\/(ar|en)\/(?!(login|register|register-mosque|student-login|parent)(\/|$))[^/]/.test(pathname);
}

/** The app's own address and the languages' addresses: they only send on to a screen */
function sendsOn(pathname) {
  return /^\/((ar|en)\/?)?$/.test(pathname);
}

/** An answer worth keeping: a whole page or file from this site, not a redirect or an error */
function keepable(response) {
  return !!response && response.status === 200 && response.type === 'basic' && !response.redirected;
}

/** A page worth keeping: of this worker's own build (a newer build's page needs files this build didn't keep) */
function keepablePage(response) {
  return keepable(response) && response.headers.get('x-halaqat-build') === BUILD;
}

/** A page is kept by its path alone: its address's query can hold a name */
function pageKey(pathname) {
  return self.location.origin + pathname;
}

/**
 * Every change to the kept pages runs in one line, one after another, so
 * signing out (which drops them) never meets a copy half kept; a copy a save
 * began before a sign-out isn't kept.
 */
let pagesLine = Promise.resolve();
function inLine(step) {
  const run = pagesLine.then(step).catch(() => undefined);
  pagesLine = run;
  return run;
}

function forgetPages() {
  generation++;
  return inLine(async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith('halaqat-pages-')).map((name) => caches.delete(name)));
  });
}

async function screensUsed(cache) {
  const list = await cache.match(pageKey(USED));
  return list ? list.json().catch(() => []) : [];
}

/** Keeps the list at the most kept: the screens used longest ago go, with their copies */
async function saveScreensUsed(cache, used) {
  await Promise.all(used.slice(MOST_PAGES).map((path) => cache.delete(pageKey(path))));
  await cache.put(pageKey(USED), new Response(JSON.stringify(used.slice(0, MOST_PAGES))));
}

/**
 * Keeps a page's copy: first in the list when it's the screen shown now; a new
 * screen otherwise goes just after the last used, so it isn't the next to go.
 */
async function keepPage(pathname, response, startedIn) {
  // (the whole page is read first, so a slow download never holds up the line, or a sign-out)
  const body = await response.blob();
  const headers = new Headers(response.headers);
  headers.set(KEPT_AT, String(Date.now()));
  const copy = new Response(body, { status: response.status, statusText: response.statusText, headers });
  return inLine(async () => {
    if (startedIn !== generation) return;
    const cache = await caches.open(PAGES_CACHE);
    await cache.put(pageKey(pathname), copy);
    const used = await screensUsed(cache);
    if (pathname === shownNow) await saveScreensUsed(cache, [pathname, ...used.filter((path) => path !== pathname)]);
    else if (!used.includes(pathname)) await saveScreensUsed(cache, [...used.slice(0, 1), pathname, ...used.slice(1)]);
  });
}

/** The screen the person has open now goes first in the list (only a screen kept for them) */
function noteShown(pathname, startedIn) {
  return inLine(async () => {
    if (startedIn !== generation) return;
    const cache = await caches.open(PAGES_CACHE);
    if (!(await cache.match(pageKey(pathname)))) return;
    const used = await screensUsed(cache);
    await saveScreensUsed(cache, [pathname, ...used.filter((path) => path !== pathname)]);
  });
}

/** The built files the page loaded before this worker was in charge (as on the first visit, or a new build) */
async function keepFiles(urls) {
  const cache = await caches.open(FILES_CACHE);
  for (const url of urls) {
    if (await cache.match(url)) continue;
    const response = await fetch(url).catch(() => null);
    if (keepable(response)) await cache.put(url, response);
  }
}

/** The kept copy to open: the screen's own, or for the app's own address the last screen used (none when the cache fails) */
async function keptCopy(pathname) {
  try {
    const cache = await caches.open(PAGES_CACHE);
    if (!sendsOn(pathname)) return await cache.match(pageKey(pathname));
    const last = (await screensUsed(cache))[0];
    if (!last || !keptScreen(last)) return undefined;
    // ("/en" asks for English: the same screen in English when it's kept too)
    const language = pathname.match(/^\/(ar|en)/)?.[1];
    for (const path of [language ? last.replace(/^\/(ar|en)/, `/${language}`) : last, last]) {
      if (await cache.match(pageKey(path))) return Response.redirect(pageKey(path), 302);
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/** The built files: their names change with every build, so a kept one is always right */
async function builtFile(event) {
  // (a cache that fails leaves the network, as with no worker)
  const kept = await caches.match(event.request, { cacheName: FILES_CACHE }).catch(() => undefined);
  if (kept) return kept;
  const response = await fetch(event.request);
  if (keepable(response)) {
    // (copied before the page reads the answer)
    const copy = response.clone();
    event.waitUntil(caches.open(FILES_CACHE).then((cache) => cache.put(event.request, copy)).catch(() => undefined));
  }
  return response;
}

/**
 * A page: the network first; when it gives no answer in a few seconds, or
 * none at all, the copy from the last visit opens, and the newer one is kept.
 * The screen becomes the last one used only when it shows (the page says so).
 */
async function page(event, pathname) {
  const startedIn = generation;
  const network = fetch(event.request).then((response) => {
    if (keptScreen(pathname) && keepablePage(response)) {
      const key = keepingKey(pathname, startedIn);
      startKeeping(key);
      event.waitUntil(
        keepPage(pathname, response.clone(), startedIn)
          .catch(() => undefined)
          .finally(() => doneKeeping(key)),
      );
    }
    return response;
  });
  event.waitUntil(network.catch(() => undefined));
  const kept = await keptCopy(pathname);
  if (!kept) return network;
  // (the network answered: the kept copy isn't needed, and the next screen waits as usual)
  let settled = false;
  const silent = () => {
    if (settled) return kept;
    settled = true;
    silentUntil = Date.now() + 10_000;
    return kept;
  };
  // (right after the network gave no answer, as on the way from the app's own address, the wait is short)
  const wait = Date.now() < silentUntil ? 300 : NETWORK_WAIT_MS;
  let timer;
  const late = new Promise((resolve) => {
    timer = setTimeout(() => resolve(silent()), wait);
  });
  // (a server that isn't answering, as behind a cut line, is no answer either)
  const answered = network.then((response) => {
    if (response.status >= 500) return silent();
    // (an answer after the kept copy opened changes nothing)
    if (settled) return response;
    settled = true;
    clearTimeout(timer);
    silentUntil = 0;
    return response;
  }, silent);
  return Promise.race([answered, late]);
}

self.addEventListener('fetch', (event) => {
  if (!BUILD || event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // (the API is another server and its answers change: they are never kept)
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(builtFile(event));
  } else if (event.request.mode === 'navigate' && (keptScreen(url.pathname) || sendsOn(url.pathname))) {
    event.respondWith(page(event, url.pathname));
  }
});

/**
 * The page tells the worker the screen it shows: it becomes the last one
 * used, and is kept once when it isn't yet (the app moves between screens
 * without loading a page). It may also name the app's files it loaded before
 * this worker was in charge. Signing out tells it to drop every kept page.
 */
self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'forget') {
    event.waitUntil(forgetPages());
    return;
  }
  if (!BUILD || data.type !== 'seen' || typeof data.path !== 'string') return;
  const pathname = data.path;
  // (files of this build only: a page left open from an earlier build names files the server no longer has)
  const files =
    data.build === BUILD && Array.isArray(data.files)
      ? data.files.filter((url) => typeof url === 'string' && url.startsWith(`${self.location.origin}/_next/static/`)).slice(0, 500)
      : [];
  if (files.length) event.waitUntil(keepFiles(files).catch(() => undefined));
  if (!keptScreen(pathname)) return;
  shownNow = pathname;
  const startedIn = generation;
  event.waitUntil(
    (async () => {
      // (looked at in the line, after any drop before it, so a copy an earlier person kept isn't taken as this one's)
      let kept = false;
      await inLine(async () => {
        kept = !!(await (await caches.open(PAGES_CACHE)).match(pageKey(pathname)));
      });
      const key = keepingKey(pathname, startedIn);
      if (kept || keeping.has(key)) return noteShown(pathname, startedIn);
      startKeeping(key);
      try {
        // (kept first in the list when it's still the screen shown once its copy comes in)
        const response = await fetch(pageKey(pathname), { credentials: 'same-origin' }).catch(() => null);
        if (keepablePage(response)) await keepPage(pathname, response, startedIn);
      } finally {
        doneKeeping(key);
      }
    })().catch(() => undefined),
  );
});

self.addEventListener('push', (event) => {
  const data = event.data?.json() ?? {};
  // The server sends the push in the language the student turned notifications on in
  const english = data.lang === 'en';
  event.waitUntil(
    self.registration.showNotification(data.title || 'حلقات', {
      body: data.body,
      icon: data.icon || '/icons/icon-192x192.png',
      badge: data.badge || '/icons/icon-72x72.png',
      tag: data.tag || 'halaqat-notification',
      data: data.data,
      dir: english ? 'ltr' : 'rtl',
      lang: english ? 'en' : 'ar',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/student-portal';
  event.waitUntil(
    clients.openWindow(url),
  );
});
