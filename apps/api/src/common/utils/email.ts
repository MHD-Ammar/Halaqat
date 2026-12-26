/**
 * Emails are kept and compared in lower case with no spaces around them, so
 * "Admin@X.com " and "admin@x.com" are the same account at sign-up and login.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
