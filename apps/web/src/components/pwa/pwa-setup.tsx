"use client";

/**
 * Registers the service worker (push notifications, and the app's files kept
 * for a weak connection) and starts listening for
 * the browser's install offer, once for the whole app.
 */

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { listenForInstall, registerServiceWorker } from "@/lib/pwa";

/** The app's built files this page has loaded (scripts, styles, fonts) */
function builtFilesLoaded(): string[] {
  const prefix = `${location.origin}/_next/static/`;
  const loaded = performance.getEntriesByType("resource").map((entry) => entry.name);
  return [...new Set(loaded.filter((url) => url.startsWith(prefix)))];
}

export function PwaSetup() {
  const pathname = usePathname();
  const shown = useRef(pathname);
  const filesTold = useRef(false);
  // (the service worker is told each screen shown: a screen opened inside the app loads no page,
  // so it keeps it then; the first time, it's also told the app's files this page loaded)
  useEffect(() => {
    shown.current = pathname;
    if (!navigator.serviceWorker?.controller) return;
    const files = filesTold.current ? undefined : builtFilesLoaded();
    filesTold.current = true;
    navigator.serviceWorker.controller.postMessage({ type: "seen", path: pathname, files, build: process.env.NEXT_PUBLIC_BUILD_ID });
  }, [pathname]);
  // (a worker that takes charge later, as on a first visit or a new build, is told too)
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const tell = () => {
      filesTold.current = true;
      navigator.serviceWorker.controller?.postMessage({
        type: "seen",
        path: shown.current,
        files: builtFilesLoaded(),
        build: process.env.NEXT_PUBLIC_BUILD_ID,
      });
    };
    navigator.serviceWorker.addEventListener("controllerchange", tell);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", tell);
  }, []);

  useEffect(() => {
    listenForInstall();
    if ("serviceWorker" in navigator) {
      registerServiceWorker().catch(() => {
        // Without it the app still works; only notifications and the kept pages wait for it
      });
    }
  }, []);
  return null;
}
