/**
 * Turning notifications on for the student's daily reminder (ADR 0004). The
 * browser asks the student first; an iPhone shows notifications only from the
 * app added to the home screen.
 */

import { api, publicApi } from "@/lib/api";
import { isAppleMobile, isInstalled, registerServiceWorker } from "@/lib/pwa";

/** What this browser can do about notifications now */
export type PushSupport = "unsupported" | "needsInstall" | "denied" | "ready";

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  if (isAppleMobile() && !isInstalled()) return "needsInstall";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return "unsupported";
  return Notification.permission === "denied" ? "denied" : "ready";
}

/** The server's public key as the Push API takes it */
function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64Url + "=".repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/**
 * Asks the student for notifications: first thing on their tap, since some
 * browsers (the iPhone app, Firefox) ask only while the tap still counts.
 */
export async function askForNotifications(): Promise<boolean> {
  return (await Notification.requestPermission()) === "granted";
}

/**
 * Tells the server where to send the student's notifications, once they're
 * allowed (askForNotifications): throws when the server refused; `made` says
 * whether this phone's subscription is new.
 */
export async function turnOnPush(publicKey: string, locale: string): Promise<{ made: boolean }> {
  // (the worker the app registered, of the build that's live; a page left open from an earlier build mustn't bring its own back)
  const registration = (await navigator.serviceWorker.getRegistration()) ?? (await registerServiceWorker());
  await navigator.serviceWorker.ready;
  const key = keyBytes(publicKey);
  let subscription = await registration.pushManager.getSubscription();
  // (one made with the server's earlier key gets no pushes: the server and the browser drop it, and it's made again)
  if (subscription && !sameKey(subscription.options.applicationServerKey, key)) {
    await api.delete("/student-portal/push/unsubscribe", { data: { endpoint: subscription.endpoint } }).catch(() => undefined);
    await subscription.unsubscribe();
    subscription = null;
  }
  const made = !subscription;
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const { endpoint, keys } = subscription.toJSON();
  try {
    // (the pushes come in the app's language the student turned them on in)
    // (with the key it was made with: the server refuses an earlier one, from a page opened before its keys changed)
    await api.post("/student-portal/push/subscribe", { endpoint, keys, serverKey: publicKey, locale: locale === "en" ? "en" : "ar" });
  } catch (error) {
    // (the server didn't take a new one: the browser lets it go too, so nothing is left half on;
    // one the phone already had stays, since the server may already hold it)
    if (made) await subscription.unsubscribe().catch(() => undefined);
    throw error;
  }
  return { made };
}

function sameKey(a: ArrayBuffer | null, b: Uint8Array): boolean {
  if (!a || a.byteLength !== b.length) return false;
  const bytes = new Uint8Array(a);
  return bytes.every((byte, i) => byte === b[i]);
}

/** This browser's push subscription now: its endpoint and the server key it was made with, or null */
export async function pushHere(): Promise<{ endpoint: string; key: ArrayBuffer | null } | null> {
  try {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    return subscription ? { endpoint: subscription.endpoint, key: subscription.options.applicationServerKey } : null;
  } catch {
    return null;
  }
}

/** Whether a subscription's key is the server's public key now */
export function madeWithKey(key: ArrayBuffer | null, publicKey: string): boolean {
  return sameKey(key, keyBytes(publicKey));
}

async function subscriptionHere(): Promise<globalThis.PushSubscription | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/**
 * Stops this student's pushes to this phone: the server drops it, and the
 * browser lets it go only when it was this student's (on a shared phone,
 * another student's reminder stays). A failure is left quiet.
 */
async function dropHere(unsubscribe: (endpoint: string) => Promise<{ data: { removed?: boolean } }>): Promise<void> {
  try {
    const subscription = await subscriptionHere();
    if (!subscription) return;
    const { data } = await unsubscribe(subscription.endpoint);
    if (data.removed) await subscription.unsubscribe();
  } catch {
    // (no answer from the server, or a browser that refuses: the phone is left as it was)
  }
}

/** Turning the reminder off on this phone, signed in */
export function turnOffPushHere(): Promise<void> {
  return dropHere((endpoint) => api.delete("/student-portal/push/unsubscribe", { data: { endpoint } }));
}

/**
 * On signing out, with the token read before it's removed: past the signed-in
 * client, so a refusal doesn't send the student to a sign-in page. With no
 * token there's nothing to ask (the phone stays until another student turns
 * the reminder on there).
 */
export async function signOutPushHere(token: string | undefined): Promise<void> {
  if (!token) return;
  await dropHere((endpoint) =>
    publicApi.delete("/student-portal/push/unsubscribe", { data: { endpoint }, headers: { Authorization: `Bearer ${token}` } }),
  );
}

/** The browser lets this phone's subscription go (the server already dropped it) */
export async function letGoHere(): Promise<void> {
  try {
    await (await subscriptionHere())?.unsubscribe();
  } catch {
    // (a browser that refuses: the server sends it nothing anyway)
  }
}
