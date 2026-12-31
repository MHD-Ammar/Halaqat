/**
 * The theme's colours by token name (e.g. "attention"), as CSS colours a
 * canvas can draw, such as confetti; empty before the page is in the browser.
 */
export function themeColors(names: readonly string[]): string[] {
  if (typeof document === "undefined") return [];
  const style = getComputedStyle(document.documentElement);
  return names
    .map((name) => style.getPropertyValue(`--${name}`).trim())
    .filter(Boolean)
    .map((value) => `hsl(${value})`);
}
