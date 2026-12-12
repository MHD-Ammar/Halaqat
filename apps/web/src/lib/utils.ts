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
 * Formats a surah title as "سورة <name>". Some sources (the Mushaf API) already
 * include the word "سورة" (often with diacritics), others don't; this avoids
 * rendering it twice.
 */
export function surahTitle(name: string): string {
  const bare = name.replace(/^\s*س[\u064B-\u0652]*و[\u064B-\u0652]*ر[\u064B-\u0652]*[ةه][\u064B-\u0652]*\s+/, "")
  return `سورة ${bare}`
}
