/** What a phone number may hold as the user types it: digits, +, -, spaces and brackets */
export const PHONE_PATTERN = /^[0-9+\-\s()]*$/;

/** The typed text with anything else dropped */
export function phoneCharacters(text: string): string {
  return text.replace(/[^0-9+\-\s()]/g, "");
}
