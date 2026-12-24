/**
 * HTTP settings read from the environment at startup: which web origins may call
 * the API, whether the Swagger docs are served, how many login tries one address
 * gets, and whether to trust a reverse proxy's client address.
 */

type Env = Record<string, string | undefined>;

const LOCAL_WEB_ORIGIN = "http://localhost:3000";

/** Default number of login tries per address per minute on each login route. */
export const DEFAULT_LOGIN_LIMIT = 10;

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

/** Login tries per address per minute: LOGIN_THROTTLE_LIMIT when it is a whole number of 1 or more. */
export function loginThrottleLimit(env: Env): number {
  const raw = env.LOGIN_THROTTLE_LIMIT ?? "";
  if (!/^\d+$/.test(raw)) return DEFAULT_LOGIN_LIMIT;
  const n = Number(raw);
  return n >= 1 && Number.isSafeInteger(n) ? n : DEFAULT_LOGIN_LIMIT;
}

/**
 * Express "trust proxy" setting from TRUST_PROXY: a number of proxy hops, "true",
 * or undefined (the default) when the API is reached directly. Behind a proxy the
 * login limit would otherwise count every user as the proxy's one address.
 */
export function trustProxySetting(env: Env): number | boolean | undefined {
  const raw = (env.TRUST_PROXY ?? "").trim();
  if (raw === "true") return true;
  if (/^\d+$/.test(raw) && Number(raw) >= 1) return Number(raw);
  return undefined;
}
