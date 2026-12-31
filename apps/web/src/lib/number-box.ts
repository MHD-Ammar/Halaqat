import { INT_COLUMN_MAX } from "@halaqat/types";
import { z } from "zod";

/** A number box's value for its input: nothing shown when it holds no number */
export function numberBoxValue(value: number | null | undefined): number | "" {
  return value === null || value === undefined || Number.isNaN(value) ? "" : value;
}

/**
 * What a number box holds: NaN for an entry that isn't a number, and `empty`
 * for a cleared box (undefined by default, which a schema calls required, or
 * null where an empty box means none), so nothing is saved as 0 by mistake.
 */
export function numberFromBox(input: HTMLInputElement, empty: null | undefined = undefined): number | null | undefined {
  if (input.validity.badInput) return Number.NaN;
  return input.value === "" ? empty : Number(input.value);
}

/** The message for a box that holds no usable number: a cleared box is required, one past any limit too big, anything else isn't a number */
export const numberIssue = (issue: { input?: unknown }, belowMessage = "wholeNumber", aboveMessage = "numberTooBig") =>
  issue.input === undefined ? "required" : issue.input === Infinity ? aboveMessage : issue.input === -Infinity ? belowMessage : "wholeNumber";

/**
 * A whole number a box must hold, from `min` to what the database takes; the
 * limits come before the whole-number check, so a huge number says it's too
 * big and a very negative one says the lowest it can be
 */
export function wholeNumber(min: 0 | 1) {
  const below = min === 0 ? "minZero" : "minOne";
  return z
    .number({ error: (issue) => numberIssue(issue, below) })
    .max(INT_COLUMN_MAX, "numberTooBig")
    .min(min, below)
    .int("wholeNumber");
}
