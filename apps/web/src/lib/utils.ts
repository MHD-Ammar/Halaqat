import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Pick the Arabic or English version of a text field for the current locale,
 * falling back to the other one when the preferred version is empty.
 */
export function localizedText(
  locale: string,
  text: string | null | undefined,
  textAr: string | null | undefined,
): string {
  return (locale === "ar" ? textAr || text : text || textAr) ?? ""
}

/**
 * Formats a date in the page's language: Arabic month names in Arabic, so no
 * English date shows on an Arabic screen. Defaults to "١٥ ديسمبر ٢٠٢٦" in
 * Arabic and "Dec 15, 2026" in English. A date-only value ("2026-12-15") is a
 * calendar day, so it is shown as that day in every time zone.
 */
export function formatDate(
  locale: string,
  date: string | number | Date,
  options: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" },
): string {
  const dayOnly = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
  return new Date(date).toLocaleDateString(
    locale === "ar" ? "ar-EG" : "en-US",
    dayOnly ? { ...options, timeZone: "UTC" } : options,
  )
}

/**
 * Formats a surah title as "سورة <name>". Some sources (the Mushaf API) already
 * include the word "سورة" (often with diacritics), others don't; this avoids
 * rendering it twice.
 */
export function surahTitle(name: string): string {
  const bare = name.replace(/^\s*س[\u064B-\u0652]*و[\u064B-\u0652]*ر[\u064B-\u0652]*[ةه][\u064B-\u0652]*\s+/, "")
  return `سورة ${bare}`
}

/** A short list of items joined the way the language writes it: "3، 7، 9" or "3, 7, 9". */
export function joinList(items: Array<string | number>, locale: string): string {
  return items.join(locale === "ar" ? "، " : ", ")
}

/** A calendar day ("YYYY-MM-DD") moved by n days, without time zone drift. */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** How many days a range covers, both ends counted ("2027-01-01" to itself is 1). */
export function daysInRange(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
}

/** Characters as the API counts them (code points, so most emoji count once) */
export function characterCount(text: string): number {
  return [...text].length;
}

/** Up to two first letters of a name, as an avatar shows them ("Ahmad Ali" -> "AA") */
export function initialsOf(name?: string | null): string {
  const letters = (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
  return letters || "?";
}
