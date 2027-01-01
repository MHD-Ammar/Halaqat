/**
 * Installing Halaqat as an app. Chrome on Android offers the install with a
 * "beforeinstallprompt" event that comes once, early, often before the page
 * that shows the install button is open; so it is kept here until then.
 * An iPhone has no such event: the user adds the app from Safari's Share menu.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * Registers the service worker: the reminder's pushes, and in a built app the
 * app's own files kept for a weak connection, apart for each build (ADR 0005;
 * in development it keeps nothing, so a change shows at once). The same
 * address for the whole build, so registering again changes nothing; a new
 * build's address starts a new worker, which drops the earlier build's copies.
 */
export function registerServiceWorker(): Promise<ServiceWorkerRegistration> {
  const build = process.env.NEXT_PUBLIC_BUILD_ID;
  return navigator.serviceWorker.register(
    process.env.NODE_ENV === "production" && build ? `/sw.js?build=${encodeURIComponent(build)}` : "/sw.js",
  );
}

/**
 * Drops the pages this phone kept (on signing out, so the next person on a
 * shared phone doesn't open the last one's screens without a connection).
 */
export async function forgetKeptPages(): Promise<void> {
  try {
    if (typeof window === "undefined" || !("caches" in window)) return;
    // (the worker drops them in its own line, so a copy it was keeping at that moment isn't kept;
    // with no worker in charge of this page, the page drops them itself)
    // (told at once when it's in charge: a sign-out that leaves the page right after doesn't wait)
    const worker = navigator.serviceWorker?.controller ?? (await navigator.serviceWorker?.getRegistration())?.active;
    if (worker) {
      worker.postMessage({ type: "forget" });
      return;
    }
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.startsWith("halaqat-pages-")).map((name) => caches.delete(name)));
  } catch {
    // (a browser that refuses: nothing was kept there)
  }
}

/** Where the small script in the page head keeps an offer that came before React loaded */
const EARLY_OFFER = "__halaqatInstallOffer";

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
let listening = false;

function changed() {
  listeners.forEach((l) => l());
}

/** Starts keeping the install offer; call once, as early as possible. */
export function listenForInstall(): void {
  if (listening || typeof window === "undefined") return;
  listening = true;
  const early = (window as unknown as Record<string, BeforeInstallPromptEvent | undefined>)[EARLY_OFFER];
  if (early) {
    deferred = early;
    changed();
  }
  window.addEventListener("beforeinstallprompt", (event) => {
    // Keep it for our own button instead of the browser's mini bar
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    changed();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    changed();
  });
}

export function subscribeInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Whether the browser offers the install now (Chrome on Android, and desktop) */
export function canPromptInstall(): boolean {
  return deferred !== null;
}

/** Opens the browser's install window; true when the user installed. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const event = deferred;
  deferred = null;
  changed();
  await event.prompt();
  return (await event.userChoice).outcome === "accepted";
}

/** Already opened as an installed app */
export function isInstalled(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

/** An iPhone or iPad, where the app is added from Safari's Share menu */
export function isAppleMobile(): boolean {
  if (typeof navigator === "undefined") return false;
  // iPadOS reports a Mac, but a Mac has no touch screen
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}
