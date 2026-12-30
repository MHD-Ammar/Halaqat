/**
 * Lists of ids kept on the phone (localStorage). Storage that is blocked,
 * full or holds something else never throws: reads come back empty and
 * writes report that nothing was kept.
 */

/** The stored text, null when there is none, undefined when storage is blocked */
export function readStored(key: string): string | null | undefined {
  try {
    return localStorage.getItem(key);
  } catch {
    return undefined;
  }
}

/** False when storage is blocked or full: nothing is remembered then */
export function writeStored(key: string, value: string | null): boolean {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

/** The ids in a stored list, or null when the text isn't a list */
export function parseIds(text: string): Set<string> | null {
  try {
    const value: unknown = JSON.parse(text);
    return Array.isArray(value) ? new Set(value.filter((id): id is string => typeof id === "string")) : null;
  } catch {
    return null;
  }
}

/** The ids kept under a key (none when missing, unreadable or blocked) */
export function readIds(key: string): Set<string> {
  return parseIds(readStored(key) ?? "[]") ?? new Set();
}
