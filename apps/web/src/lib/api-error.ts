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
 *  1b. Request checks failed: their lines when each is known; otherwise the
 *      API's Arabic (which names the ones it knows), or in English each known
 *      line and the generic validation line once for the rest.
 *  2. Otherwise the API's Arabic message (messageAr), when the UI is Arabic.
 *  3. Otherwise fall back to a generic message keyed by HTTP status.
 *  4. Otherwise a final generic fallback.
 *
 * All keys live under the `ApiErrors` namespace in the message catalogues.
 */

import { failedCheckMessages, LEVEL_GIFT_MAX_XP, LEVEL_GIFT_MESSAGES, MILESTONE_FORM_MESSAGES, REMINDER_MESSAGES, STORE_FORM_MESSAGES } from "@halaqat/types";
import type { AxiosError } from "axios";

import { limitValues } from "./form-limits";

/**
 * Minimal translator shape this module needs: key → string. It is intentionally
 * narrower than next-intl's full signature (plain values only) so a next-intl
 * `useTranslations("ApiErrors")` result is assignable to it without type friction.
 */
export type Translator = (key: string, values?: Record<string, string | number>) => string;

/**
 * Map of exact backend messages → translation keys (under `ApiErrors`).
 * Keep the left-hand side identical to what the API throws.
 */
const KNOWN_MESSAGE_KEYS: Record<string, string> = {
  "You do not have permission to view this student": "forbiddenStudent",
  // Staff accounts: an admin keeps their own account, and a mosque keeps one admin
  "You can't change your own role": "ownRoleFixed",
  "You can't remove your own account": "ownAccountKept",
  "A mosque needs at least one admin": "lastAdmin",
  "Cannot move student to a circle you do not own": "forbiddenCircleMove",
  "لا يمكنك الوصول إلى ملف طالب آخر": "forbiddenStudent", // legacy/Arabic-thrown safety net
  // A level gift or a store item: what's wrong, and claiming it
  [LEVEL_GIFT_MESSAGES.xp]: "rewardXpInvalid",
  [LEVEL_GIFT_MESSAGES.frame]: "rewardFrameInvalid",
  [LEVEL_GIFT_MESSAGES.title]: "rewardTitleInvalid",
  [LEVEL_GIFT_MESSAGES.type]: "giftTypeInvalid",
  [LEVEL_GIFT_MESSAGES.misconfigured]: "rewardMisconfigured",
  "Milestone already claimed": "giftAlreadyClaimed",
  "Milestone not found or not unlocked yet": "giftNotFound",
  "This reward is no longer available": "rewardUnavailable",
  [LEVEL_GIFT_MESSAGES.valueWithKind]: "rewardValueWithKind",
  [LEVEL_GIFT_MESSAGES.kindWithValue]: "rewardKindWithValue",
  [MILESTONE_FORM_MESSAGES.level]: "giftLevelInvalid",
  [MILESTONE_FORM_MESSAGES.title]: "giftNameInvalid",
  [MILESTONE_FORM_MESSAGES.value]: "giftValueTooLong",
  [MILESTONE_FORM_MESSAGES.valueMissing]: "giftValueMissing",
  [REMINDER_MESSAGES.oldKey]: "reminderOldKey",
  [STORE_FORM_MESSAGES.name]: "storeNameInvalid",
  [STORE_FORM_MESSAGES.nameAr]: "storeNameArInvalid",
  [STORE_FORM_MESSAGES.icon]: "storeIconInvalid",
  [STORE_FORM_MESSAGES.number]: "storeNumberInvalid",
  [STORE_FORM_MESSAGES.active]: "storeActiveMissing",
  [STORE_FORM_MESSAGES.kind]: "storeKindInvalid",
  [STORE_FORM_MESSAGES.value]: "storeValueInvalid",
  [STORE_FORM_MESSAGES.description]: "storeDescriptionInvalid",
  [STORE_FORM_MESSAGES.stockMoved]: "storeStockMoved",
  [STORE_FORM_MESSAGES.stockWithRead]: "storeStockWithRead",
  // The store and quests say why a step can't be taken
  "Not enough XP": "notEnoughXp",
  "Level too low": "levelTooLow",
  "Purchase limit reached": "purchaseLimitReached",
  "Out of stock": "outOfStock",
  "Item is not available": "itemUnavailable",
  "Quest is not active": "questNotActive",
  "Quest already completed for this period": "questAlreadyDone",
};

/** The limits some of those messages name, given to each translation */
// (the limit as plain digits: a formatted "100,000" would read as a value the
// check refuses; the frames as the screen names them)
const messageValues = (values?: MessageValues) => ({
  max: String(LEVEL_GIFT_MAX_XP),
  frames: values?.frames ?? "",
  ...limitValues,
});


/** What a screen can give the messages it may show: the frames' names in its language */
export interface MessageValues {
  frames?: string;
}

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
  504: "serverError",
};

interface ApiErrorBody {
  message?: string | string[];
  /** The request checks that failed, one message each, when several did */
  details?: unknown;
  code?: string;
  /** The English message, set by the api client when it shows the Arabic one */
  messageEn?: string | string[];
  statusCode?: number;
}

/** The HTTP status of a failed request, if it got an answer */
export function apiStatus(error: unknown): number | undefined {
  return (error as AxiosError | undefined)?.response?.status;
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
 * @param values - what the screen can name in a message (the frames' names)
 */
export function getApiErrorMessage(error: unknown, t: Translator, values?: MessageValues): string {
  const raw = extractApiMessage(error);
  const english = extractApiMessage(error, true);

  // 1. Known message → specific translation
  const translate = (message: string) => {
    const key = KNOWN_MESSAGE_KEYS[message] as string;
    // A screen that gives no frame names gets the message without the list
    if (key === "rewardFrameInvalid" && !values?.frames) return t("rewardFrameInvalidNoList");
    return t(key, messageValues(values));
  };
  if (english && KNOWN_MESSAGE_KEYS[english]) return translate(english);

  // 1b. Request checks failed: their lines when each is known here; else the
  // API's Arabic, which names those it knows; else (English) each known line
  // and the generic validation line once for the rest
  const data = (error as AxiosError<ApiErrorBody> | undefined)?.response?.data;
  const checks = failedCheckMessages(data?.code, data?.details);
  if (checks.length > 0) {
    const knownChecks = checks.filter((check) => KNOWN_MESSAGE_KEYS[check]);
    if (knownChecks.length === checks.length) return knownChecks.map(translate).join(" ");
    if (raw && raw !== english) return raw;
    return [...knownChecks.map(translate), t("validation")].join(" ");
  }

  // 2. The API's own Arabic message, when the api client swapped it in.
  if (raw && raw !== english) return raw;

  // 3. No answer at all (offline, or the server can't be reached): say so
  const failed = error as AxiosError | undefined;
  if (failed?.isAxiosError && !failed.response) return t(failed.code === "ECONNABORTED" ? "timeout" : "network");

  // 4. HTTP status → generic translation.
  const status = apiStatus(error);
  if (status && STATUS_KEYS[status]) {
    return t(STATUS_KEYS[status] as string);
  }

  // 4. Last resort: the raw message (still informative) or a generic line.
  return raw ?? t("generic");
}
