/**
 * HTTP settings read from the environment at startup: which web origins may call
 * the API, whether the Swagger docs are served, how many login tries one address
 * gets, and whether to trust a reverse proxy's client address.
 */

import { normalizeEmail } from "./email";

type Env = Record<string, string | undefined>;

const LOCAL_WEB_ORIGIN = "http://localhost:3000";

/** Default number of login tries per account per address per minute on each login route. */
export const DEFAULT_LOGIN_LIMIT = 10;

/**
 * Tries one address may make per minute on one route across all accounts, as
 * a multiple of the per-account limit: a whole circle logging in on the
 * mosque's Wi-Fi shares one address, so this is the wider net against trying
 * many accounts. Each route (staff login, student login, sign-up) counts apart.
 */
export const LOGIN_ADDRESS_FACTOR = 10;

/**
 * The same for student login, where several circles of a large mosque can log
 * in from one Wi-Fi at the start of class.
 */
export const STUDENT_LOGIN_ADDRESS_FACTOR = 50;

/** Window, in milliseconds, that the login limit counts over. */
export const LOGIN_WINDOW_MS = 60_000;

function isProduction(env: Env): boolean {
  return env.NODE_ENV === "production";
}

/**
 * Origins allowed by CORS: every comma-separated entry of FRONTEND_URL, plus the
 * local web app outside production. Production never allows localhost by default.
 */
export function corsOrigins(env: Env): string[] {
  const origins = (env.FRONTEND_URL ?? "")
    .split(",")
    .map((o) => o.trim().replace(/\/+$/, ""))
    .filter(Boolean);
  if (!isProduction(env)) origins.push(LOCAL_WEB_ORIGIN);
  return [...new Set(origins)];
}

/** Swagger is served outside production, or in production only when SWAGGER_ENABLED=true. */
export function swaggerEnabled(env: Env): boolean {
  return !isProduction(env) || env.SWAGGER_ENABLED === "true";
}

/** Login tries per account per address per minute: LOGIN_THROTTLE_LIMIT when it is a whole number of 1 or more. */
export function loginThrottleLimit(env: Env): number {
  const raw = env.LOGIN_THROTTLE_LIMIT ?? "";
  if (!/^\d+$/.test(raw)) return DEFAULT_LOGIN_LIMIT;
  const n = Number(raw);
  return n >= 1 && Number.isSafeInteger(n) ? n : DEFAULT_LOGIN_LIMIT;
}

/**
 * Whether trusting the proxy's X-Forwarded-For is safe, so nobody can reach
 * the API directly and pick their own address. Always outside production; in
 * production only when the API itself listens on a loopback IP (LISTEN_HOST), or
 * Docker publishes its port on 127.0.0.1 only (API_BIND, passed in by
 * docker-compose.prod.yml as DOCKER_PUBLISHED_HOST).
 */
export function proxyTrustIsSafe(env: Env): boolean {
  if (env.NODE_ENV !== "production") return true;
  // Docker writes an IPv6 address in brackets ([::1])
  const published = (env.DOCKER_PUBLISHED_HOST ?? "").trim().replace(/^\[(.*)\]$/, "$1");
  return LOOPBACK.has(listenHost(env) ?? "") || LOOPBACK.has(published);
}

/** Loopback addresses, written as IPs: "localhost" may bind to ::1 only and miss a proxy on 127.0.0.1. */
const LOOPBACK = new Set(["127.0.0.1", "::1"]);

/**
 * Whether a connection's address is loopback or a private network, as a proxy
 * on the same machine or Docker network would be. A public address is a user
 * reaching the API directly, even if their own network adds X-Forwarded-For.
 */
export function isLocalNetworkAddress(address: string | undefined): boolean {
  const ip = (address ?? "").replace(/^::ffff:/, "");
  if (ip === "::1" || /^127\./.test(ip) || /^10\./.test(ip) || /^192\.168\./.test(ip)) return true;
  // 172.16/12 (Docker), 169.254/16 (link-local), 100.64/10 (carrier-grade NAT, e.g. Tailscale)
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip) || /^169\.254\./.test(ip)) return true;
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)) return true;
  // fc00::/7 (unique local) and fe80::/10 (link-local)
  return /^f[cd][0-9a-f]{2}:/i.test(ip) || /^fe[89ab][0-9a-f]:/i.test(ip);
}

/**
 * Whether a call from the local proxy shows it doesn't send the client's
 * address (Express reads X-Forwarded-For): it sends only X-Real-IP or
 * Forwarded, or a browser call (it has an Origin) carries no address at all, as
 * with a plain proxy_pass. Every user would then share the proxy's address.
 */
export function proxyMisconfigured(headers: Record<string, unknown>): boolean {
  if (headers["x-forwarded-for"]) return false;
  return Boolean(headers["x-real-ip"] || headers.forwarded || headers.origin);
}

/** Address the API listens on: LISTEN_HOST when set, otherwise every interface. */
export function listenHost(env: Env): string | undefined {
  const host = (env.LISTEN_HOST ?? "").trim();
  return host || undefined;
}

/**
 * The container's default gateway from /proc/net/route (hex, little-endian),
 * which is where Docker's published port and an nginx on the host reach it from.
 */
export function defaultGatewayFromRoutes(routeTable: string): string | undefined {
  for (const line of routeTable.split("\n").slice(1)) {
    const [, destination, gateway] = line.trim().split(/\s+/);
    if (destination !== "00000000" || !gateway || !/^[0-9A-Fa-f]{8}$/.test(gateway)) continue;
    const bytes = gateway.match(/../g)!.map((b) => parseInt(b, 16)).reverse();
    return bytes.join(".");
  }
  return undefined;
}

/**
 * Express "trust proxy" check for the API in Docker: the nearest hop must be
 * the gateway (the host's nginx through the published port), so another
 * container on the network can't set its own X-Forwarded-For.
 */
export function trustThroughGateway(hops: number, gateway: string): (addr: string, i: number) => boolean {
  return (addr, i) => i < hops && (i > 0 || addr === gateway || addr === `::ffff:${gateway}`);
}

/** Whether the API runs in Docker behind its published loopback port, not on a loopback LISTEN_HOST. */
export function trustsDockerGateway(env: Env): boolean {
  return env.NODE_ENV === "production" && !LOOPBACK.has(listenHost(env) ?? "");
}

/**
 * Whether TRUST_PROXY=0 (nothing in front) contradicts a port that only a
 * local proxy can reach: then every user would share the proxy's address.
 */
export function directSetupContradicted(env: Env): boolean {
  if ((env.TRUST_PROXY ?? "").trim() !== "0") return false;
  const published = (env.DOCKER_PUBLISHED_HOST ?? "").trim().replace(/^\[(.*)\]$/, "$1");
  return LOOPBACK.has(listenHost(env) ?? "") || LOOPBACK.has(published);
}

/**
 * Whether TRUST_PROXY says how the API is reached: a number of proxy hops, or
 * 0 when nothing sits in front of it. A production API needs this said, since
 * a proxy nobody declared makes every user share its address for the login limit.
 */
export function proxySetupDeclared(env: Env): boolean {
  return (env.TRUST_PROXY ?? "").trim() === "0" || trustProxySetting(env) !== undefined;
}

/**
 * Express "trust proxy" setting from TRUST_PROXY: the number of proxy hops in
 * front of the API (1 behind one nginx), or undefined (the default) when it is
 * reached directly. "true" is refused: it would trust an X-Forwarded-For that
 * the client writes itself, and anyone could skip the login limit.
 */
export function trustProxySetting(env: Env): number | undefined {
  const raw = (env.TRUST_PROXY ?? "").trim();
  if (/^\d+$/.test(raw) && Number(raw) >= 1 && Number(raw) <= 10) return Number(raw);
  return undefined;
}

/**
 * Key for the per-account login limit: the caller's address plus the email or
 * username it tries, so students logging in together from one network each get
 * their own count while guessing one account's password stays limited.
 */
export function loginTracker(ip: string | undefined, body: unknown): string {
  return `${ip ?? ""}|${loginIdentifier(body)}`;
}

/** The email (lowercased) or username a login or sign-up body tries, trimmed and capped. */
function loginIdentifier(body: unknown): string {
  const fields = (body ?? {}) as { email?: unknown; username?: unknown };
  // The same normalizing as the account lookup, so the limit counts one key per
  // account: emails ignore letter case, student usernames don't
  if (typeof fields.email === "string") return normalizeEmail(fields.email).slice(0, 200);
  return typeof fields.username === "string" ? fields.username.trim().slice(0, 200) : "";
}

/** Key for a limit on a signed-in route: the account, wherever it calls from. */
export function signedInTracker(user: unknown): string {
  const id = (user as { id?: unknown } | undefined)?.id;
  return `user:${typeof id === "string" ? id : ""}`;
}
