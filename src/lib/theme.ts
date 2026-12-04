/**
 * The colour theme a person picks on /account. `system` follows the OS; the
 * other two pin it. The preference lives on `user.theme`, and a copy rides in
 * a cookie so the root layout can paint the right theme on the first byte,
 * including on /auth and public share pages, without a database read.
 */
export const THEMES = ["system", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const DEFAULT_THEME: Theme = "system";

/** Readable from client code too: `ThemeSync` writes it there. Not httpOnly. */
export const THEME_COOKIE = "asaph-theme";

/** A year: it's a display preference, and the database copy wins on any signed-in page anyway. */
export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function isTheme(value: unknown): value is Theme {
  return typeof value === "string" && (THEMES as readonly string[]).includes(value);
}

/** Anything unrecognised — a missing cookie, an old or hand-edited value — is `system`. */
export function parseTheme(value: unknown): Theme {
  return isTheme(value) ? value : DEFAULT_THEME;
}
