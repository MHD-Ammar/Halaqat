/**
 * API Error Translation
 *
 * The backend returns `message` in English and `messageAr` beside it; in the
 * Arabic UI the api client swaps the Arabic one into `message`. This module centralises that
 * mapping so every surface shows a consistent, localized message instead of a
 * raw backend string.
 *
 * Resolution order:
 *  1. Match the backend's English message against a known key (KNOWN_MESSAGE_KEYS).
 *  2. Otherwise the API's Arabic message (messageAr), when the UI is Arabic.
 *  3. Otherwise fall back to a generic message keyed by HTTP status.
 *  4. Otherwise a final generic fallback.
 *
 * All keys live under the `ApiErrors` namespace in the message catalogues.
 */

import type { AxiosError } from "axios";

/**
 * Minimal translator shape this module needs: key → string. It is intentionally
 * narrower than next-intl's full signature (we never pass interpolation values
 * here) so a next-intl `useTranslations("ApiErrors")` result is assignable to
 * it without type friction.
 */
export type Translator = (key: string) => string;

/**
 * Map of exact backend messages → translation keys (under `ApiErrors`).
 * Keep the left-hand side identical to what the API throws.
 */
const KNOWN_MESSAGE_KEYS: Record<string, string> = {
  "You do not have permission to view this student": "forbiddenStudent",
  "Cannot move student to a circle you do not own": "forbiddenCircleMove",
  "لا يمكنك الوصول إلى ملف طالب آخر": "forbiddenStudent", // legacy/Arabic-thrown safety net
};

/** Generic fallbacks keyed by HTTP status code. */
const STATUS_KEYS: Record<number, string> = {
  400: "badRequest",
  401: "unauthorized",
  403: "forbidden",
  404: "notFound",
  409: "conflict",
  422: "validation",
  429: "tooManyRequests",
  500: "serverError",
  502: "serverError",
  503: "serverError",
};

interface ApiErrorBody {
  message?: string | string[];
  /** The English message, set by the api client when it shows the Arabic one */
  messageEn?: string | string[];
  statusCode?: number;
}

/** Pull the raw backend message (string) out of an axios error, if any. */
export function extractApiMessage(error: unknown, english = false): string | null {
  const axiosErr = error as AxiosError<ApiErrorBody> | undefined;
  const data = axiosErr?.response?.data;
  if (!data) return null;
  const msg = english ? (data.messageEn ?? data.message) : data.message;
  if (Array.isArray(msg)) return msg[0] ?? null; // class-validator returns arrays
  return msg ?? null;
}

/**
 * Translate an API error into a localized, user-facing string.
 *
 * @param error - the caught error (typically an AxiosError)
 * @param t - a translator scoped to the `ApiErrors` namespace
 *            (e.g. `useTranslations("ApiErrors")`)
 */
export function getApiErrorMessage(error: unknown, t: Translator): string {
  const raw = extractApiMessage(error);
  const english = extractApiMessage(error, true);

  // 1. Known message → specific translation.
  if (english && KNOWN_MESSAGE_KEYS[english]) {
    return t(KNOWN_MESSAGE_KEYS[english] as string);
  }

  // 2. The API's own Arabic message, when the api client swapped it in.
  if (raw && raw !== english) return raw;

  // 3. HTTP status → generic translation.
  const status = (error as AxiosError | undefined)?.response?.status;
  if (status && STATUS_KEYS[status]) {
    return t(STATUS_KEYS[status] as string);
  }

  // 4. Last resort: the raw message (still informative) or a generic line.
  return raw ?? t("generic");
}
