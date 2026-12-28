"use client";

/**
 * Registers the service worker (push notifications) and starts listening for
 * the browser's install offer, once for the whole app.
 */

import { useEffect } from "react";

import { listenForInstall } from "@/lib/pwa";

export function PwaSetup() {
  useEffect(() => {
    listenForInstall();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Without it the app still works; only notifications wait for it
      });
    }
  }, []);
  return null;
}
