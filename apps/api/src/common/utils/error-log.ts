/**
 * Errors as the logs show them, for the API (see GlobalExceptionFilter) and
 * the command-line scripts (see print-error.ts): never the values a database
 * error carries (what a user sent or a script was saving).
 */

import { QueryFailedError, TypeORMError } from "typeorm";

type DriverError = { code?: string; message?: string; constraint?: string; table?: string; column?: string };

/** `instanceof` that never throws (a revoked Proxy throws on it) */
export function isInstance<T>(value: unknown, type: abstract new (...args: never[]) => T): value is T {
  try {
    return value instanceof type;
  } catch {
    return false;
  }
}

function driverErrorOf(exception: unknown): DriverError | undefined {
  if (!isInstance(exception, QueryFailedError)) return undefined;
  return (exception as QueryFailedError & { driverError?: DriverError }).driverError;
}

/**
 * Postgres's own message, only where it can't hold a value a user sent:
 * "value too long for type character varying(100)" (22001) and errors in our
 * own SQL or the server (42 undefined column or table, 0A, XX), which name
 * the column or function that is missing.
 */
export function safeDatabaseMessage(d: DriverError | undefined): string | undefined {
  const code = d?.code ?? "";
  if (code === "22001" || /^(42|0A|XX)/.test(code)) return d?.message;
  return undefined;
}

/**
 * Where a database error happened, for the log only: the code, table, column
 * and constraint, plus the message where safeDatabaseMessage() allows it.
 * Other messages and Postgres's detail are left out because they can hold the
 * values a user sent (an email, a phone number, raw input).
 */
export function databaseDetail(exception: unknown): string {
  try {
    const d = driverErrorOf(exception);
    if (!d) return "";
    const parts = [d.code, safeDatabaseMessage(d), d.table && `table=${d.table}`, d.column && `column=${d.column}`, d.constraint && `constraint=${d.constraint}`];
    return ` (db: ${parts.filter(Boolean).join("; ")})`;
  } catch {
    // A field that throws when read: nothing more to say about where
    return "";
  }
}

/** A database error's code (23505...), read so that it never throws */
export function databaseCode(exception: unknown): string | undefined {
  try {
    const code = driverErrorOf(exception)?.code;
    return typeof code === "string" ? code : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A thrown value that isn't an Error (an object, a function): only its kind
 * and a `code` shaped like a Node errno name (ECONNRESET...), never its other
 * fields. Its toString and tag never run; `code` is read only as a plain
 * data property, so no getter of its own runs (a Proxy's traps still may,
 * which only ever loses the code).
 */
export function thrownObject(value: object): string {
  let kind = typeof value === "function" ? "function" : "object";
  let code: unknown;
  try {
    if (kind === "object") kind = Array.isArray(value) ? "Array" : Object.getPrototypeOf(value) === Object.prototype ? "Object" : "object";
    const own = Object.getOwnPropertyDescriptor(value, "code");
    code = own && "value" in own ? own.value : undefined;
  } catch {
    // A revoked Proxy, a throwing trap: the kind is enough
  }
  return `A thrown ${kind}${typeof code === "string" && /^E[A-Z0-9_]{2,39}$/.test(code) ? ` (${code})` : ""}`;
}

/** A thrown value as text: an object or a function by its kind only (see thrownObject) */
export function thrownValue(value: unknown): string {
  return (typeof value === "object" && value !== null) || typeof value === "function" ? thrownObject(value) : String(value);
}

/** A frame's location: node: internals, or a .js/.ts file (by path, file:// URL or Windows path) with its line and column */
const LOCATION = String.raw`(?:node:[\w./-]+|(?:\/|file:\/\/|[A-Za-z]:\\).*?\.[cm]?[jt]sx?)(?::\d+){2}`;
/** A frame's function: "fn", "async fn", "new Cls", "get prop", "set prop", "fn [as alias]" (no spaces in the name itself) */
const FUNCTION = String.raw`(?:async )?(?:(?:new|get|set) )?[^\s()]+(?: \[as [^\]]+\])?`;
/**
 * A stack frame as V8 writes one: "at FUNCTION (LOCATION)" or "at [async]
 * LOCATION". A path may hold spaces and parentheses (C:\Program Files (x86)),
 * but must end in a code file, so a quoted value is hard to pass off as one.
 */
const FRAME = new RegExp(String.raw`^\s+at (?:${FUNCTION} \(${LOCATION}\)|(?:async )?${LOCATION})$`);

/**
 * TypeORM errors whose message names only the code's own things (a property,
 * an entity), never a value: their message is kept for the log (not the base
 * TypeORMError, which can quote a value it was given)
 */
const VALUE_FREE_ERRORS = new Set([
  "EntityPropertyNotFoundError",
  "EntityMetadataNotFoundError",
  "CannotExecuteNotConnectedError",
  "OptimisticLockVersionMismatchError",
]);

/**
 * The stack for the log. A database error's first line is Postgres's message,
 * which can quote what the user sent, so it is replaced by the error's name;
 * databaseDetail() says where it happened and keeps the message when it is
 * safe. Any other TypeORM error's message can quote the query's values too (a
 * not-found error quotes its criteria, an email say), unless it is known to
 * hold none. Frames are kept only when the stack starts with the message as
 * it is now, skipping its lines by count, and only lines shaped like a real
 * frame (a file path or node: with its line and column), so a quoted value is
 * hard to pass off as one. An error whose fields can't be read (a throwing
 * getter, a Proxy) is given by a fixed line.
 */
export function stackForLog(exception: unknown): string {
  if (!isInstance(exception, Error)) return thrownValue(exception);
  try {
    const name = String(exception.name);
    const stack = String(exception.stack || name);
    if (!isInstance(exception, TypeORMError) || VALUE_FREE_ERRORS.has(name)) return stack;
    const message = String(exception.message);
    const head = message ? `${name}: ${message}` : name;
    const frames = stack === head || stack.startsWith(`${head}\n`) ? stack.split("\n").slice(head.split("\n").length) : [];
    return [name, ...frames.filter((l) => FRAME.test(l))].join("\n");
  } catch {
    return "An error whose fields can't be read";
  }
}

/** One line for a log: the error's name or message as stackForLog keeps it, and where it happened */
export function errorSummary(exception: unknown): string {
  // A thrown text or number is given by its kind, as in stackWithCauses
  if (exception === null) return "A thrown null";
  if (!isInstance(exception, Error) && typeof exception !== "object" && typeof exception !== "function") return `A thrown ${typeof exception}`;
  return `${stackForLog(exception).split("\n")[0]}${databaseDetail(exception)}`;
}

/** Reads a field that may throw (a getter, a Proxy): undefined then */
export function safely<T>(read: () => T): T | undefined {
  try {
    return read();
  } catch {
    return undefined;
  }
}

/** How errorLines writes an error: for a script (printError) or the API's logs (stackWithCauses) */
export interface ErrorLinesOptions {
  /** The database detail on the first line (the API's messages already carry it) */
  detailOnTop?: boolean;
  /** A thrown text or number as itself at the top (a script's own message), else by its kind */
  valueOnTop?: boolean;
}

/** At most this many errors inside one AggregateError, message lines and frames in one stack, and printed lines in all */
const MAX_MEMBERS = 10;
const MAX_MESSAGE_LINES = 20;
const MAX_FRAMES = 20;
const MAX_LINES = 200;

/** The labels errorLines puts before a cause or an error inside another */
const LABEL = /^(Caused by:|Inside it \(\d+ of \d+\):)$/;

/** The note for lines left out */
function moreLines(count: number): string {
  return count === 1 ? "(1 more line not shown)" : `(${count} more lines not shown)`;
}

/**
 * An error as log-safe lines: its stack, its cause, then the errors inside an
 * AggregateError, each labelled, never its other fields. A value inside an
 * error that isn't an Error is given by its kind only (a cause can be a phone
 * number). It goes 3 levels deep, 10 errors inside an AggregateError, 20
 * lines of a message, 20 frames in a stack and 200 printed lines in all, and
 * says each time it leaves something out. The cause comes before the errors inside, so a cut at
 * the end keeps it.
 */
export function errorLines(error: unknown, options: ErrorLinesOptions = {}): string[] {
  const entries = linesOf(error, { detailOnTop: true, valueOnTop: true, ...options }, 0);
  // An entry can be a whole stack: count and cut by printed lines
  const total = entries.reduce((sum, one) => sum + one.split("\n").length, 0);
  if (total <= MAX_LINES) return entries;
  const kept: string[] = [];
  let used = 0;
  for (const entry of entries) {
    const printed = entry.split("\n");
    if (used + printed.length > MAX_LINES - 1) {
      const room = MAX_LINES - 1 - used;
      if (room > 0) kept.push(printed.slice(0, room).join("\n"));
      let shown = used + Math.max(room, 0);
      // A label with nothing under it goes too
      if (LABEL.test(kept.at(-1) ?? "")) {
        kept.pop();
        shown -= 1;
      }
      // This counts the printed lines left out; a note among them stood for more, hence "at least"
      kept.push(`(at least ${total - shown} more lines of this error not shown)`);
      return kept;
    }
    kept.push(entry);
    used += printed.length;
  }
  return kept;
}

function linesOf(error: unknown, options: ErrorLinesOptions, depth: number): string[] {
  // A missing cause gives nothing; a script that threw nothing says so
  if (error === null || error === undefined) return depth === 0 ? [`A thrown ${String(error)}`] : [];
  if (!isInstance(error, Error)) {
    const asText = typeof error === "object" || typeof error === "function" || (depth === 0 && options.valueOnTop);
    return [asText ? thrownValue(error) : `A thrown ${typeof error}`];
  }
  // The database detail goes on the headline, beside the error's name
  const [headline = "", ...frames] = stackForLog(error).split("\n");
  const detail = depth > 0 || options.detailOnTop ? databaseDetail(error) : "";
  // The frames are the "at" lines at the end, in order, no more than the
  // engine records (Error.stackTraceLimit, read now); anything before them is
  // the message. A best guess: a stack quoted in the message stays there only
  // when the real stack is full, as it is for most errors of the API
  const body = [...frames];
  while (body.length > 0 && body.at(-1)!.trim() === "") body.pop();
  const limit = typeof Error.stackTraceLimit === "number" && Error.stackTraceLimit >= 0 ? Error.stackTraceLimit : Infinity;
  let first = body.length;
  while (first > 0 && body.length - first < limit && /^\s+at /.test(body[first - 1]!)) first -= 1;
  const message = body.slice(0, first);
  const calls = body.slice(first);
  // A message keeps MAX_MESSAGE_LINES lines with its headline (and its note
  // when cut), the frames MAX_FRAMES, so a 30-line message still leaves room
  // for where it failed
  const fits = message.length <= MAX_MESSAGE_LINES - 1;
  const shownMessage = fits ? message : [...message.slice(0, MAX_MESSAGE_LINES - 2), moreLines(message.length - (MAX_MESSAGE_LINES - 2))];
  const lines = [[`${headline}${detail}`, ...shownMessage, ...calls.slice(0, MAX_FRAMES)].join("\n")];
  if (calls.length > MAX_FRAMES) lines.push(moreLines(calls.length - MAX_FRAMES));
  // Connecting to localhost on both IPv4 and IPv6 fails as one AggregateError with no message
  const inner = isInstance(error, AggregateError) ? safely(() => error.errors as unknown) : undefined;
  // Only the members shown are copied (Promise.any can give a million)
  const count = safely(() => (Array.isArray(inner) ? inner.length : 0)) ?? 0;
  const each = safely(() => (Array.isArray(inner) ? (inner as unknown[]).slice(0, MAX_MEMBERS) : [])) ?? [];
  const cause = safely(() => error.cause);
  if (depth >= 3) {
    // The chain is cut here: say so, rather than drop it without a word
    if (count > 0 || (cause !== undefined && cause !== null)) lines.push("(more not shown)");
    return lines;
  }
  const caused = linesOf(cause, options, depth + 1);
  if (caused.length > 0) lines.push("Caused by:", ...caused);
  for (let i = 0; i < each.length; i += 1) {
    // By position, an empty member or a gap included, so the count is the real one
    const one = each[i];
    const nested = linesOf(one, options, depth + 1);
    lines.push(`Inside it (${i + 1} of ${count}):`, ...(nested.length > 0 ? nested : [`A thrown ${String(one)}`]));
  }
  if (count > each.length) lines.push(`(${count - each.length} more inside it not shown)`);
  return lines;
}

/**
 * The stack for one of the API's logs, with the errors inside it and its
 * cause (see errorLines): the message beside it already carries the database
 * detail, and a thrown text or number is given by its kind
 */
export function stackWithCauses(exception: unknown): string {
  return errorLines(exception, { detailOnTop: false, valueOnTop: false }).join("\n");
}
