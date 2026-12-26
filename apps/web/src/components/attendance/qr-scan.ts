/**
 * Reading a student's login card QR code (from the class import): it opens
 * `/<locale>/student-login?u=<username>`, so the username names the student.
 */

/** The username a scanned card's text carries, or null when it isn't one of our cards. */
export function usernameFromCard(text: string): string | null {
  try {
    const url = new URL(text);
    if (!/\/student-login\/?$/.test(url.pathname)) return null;
    const username = url.searchParams.get("u")?.trim();
    return username ? username : null;
  } catch {
    return null;
  }
}
