/**
 * A save key: a form sends one with a save, and sends the same one again when
 * it can't tell whether that save went through. The server keeps the answer
 * of a save made with a key, so the same save sent twice is made once.
 */

/** The request header that carries a save key */
export const SAVE_KEY_HEADER = "Idempotency-Key";

/** The answer header that says it was given back from the same save made earlier */
export const SAVE_REPLAYED_HEADER = "Idempotency-Replayed";

/** The error answer header that says the save's claim ended unanswered (it may have been made) */
export const SAVE_ENDED_HEADER = "Idempotency-Ended";

/**
 * How long the server counts an unanswered save as still on its way, unless it
 * ended already: far longer than any save takes (the server stopped under one older)
 */
export const SAVE_ON_ITS_WAY_MS = 15 * 60 * 1000;

/** How long the server keeps a save key; a save waiting longer is never sent again */
export const SAVE_KEY_KEPT_MS = 24 * 60 * 60 * 1000;

/** What a save key looks like: a random id, 16 to 64 letters, digits and dashes */
export const SAVE_KEY_PATTERN = /^[A-Za-z0-9-]{16,64}$/;

/** The server's answers about a save key, which the app tells apart */
export const SAVE_KEY_MESSAGES = {
  invalid: "The save key isn't valid",
  reused: "This save key was used for another save",
  inProgress: "This save is still on its way",
  unsettled: "This save ended without an answer; check whether it was made",
} as const;
