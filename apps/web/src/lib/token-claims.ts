/** What a sign-in token says of its account (who and which role), as far as the app reads it */
export interface TokenClaims {
  sub?: string;
  role?: string;
}

/**
 * The claims in a sign-in token's middle part (base64url JSON), or null when
 * it can't be read. The app only reads them (which page to open, whose held
 * keys); the server checks the token itself.
 */
export function tokenClaims(token: string | undefined): TokenClaims | null {
  const part = token?.split(".")[1];
  if (!part) return null;
  try {
    const claims: unknown = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    if (typeof claims !== "object" || claims === null) return null;
    const { sub, role } = claims as Record<string, unknown>;
    return { sub: typeof sub === "string" ? sub : undefined, role: typeof role === "string" ? role : undefined };
  } catch {
    return null;
  }
}
