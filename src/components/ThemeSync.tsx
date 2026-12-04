"use client";

import { useEffect } from "react";
import { THEME_COOKIE, THEME_COOKIE_MAX_AGE, type Theme } from "@/lib/theme";

/**
 * Brings this browser in line with the saved preference. The root layout paints
 * from a cookie, which a new device, a cleared browser or a change made on
 * another device leaves wrong; the account's own value is the truth, so a
 * signed-in page rewrites both the attribute and the cookie when they differ.
 * The first page on such a device may show the old theme for a moment; every
 * page after it is right from the first byte.
 */
export function ThemeSync({ theme }: { theme: Theme }) {
  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.theme === theme) return;
    root.dataset.theme = theme;
    document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=${THEME_COOKIE_MAX_AGE}; samesite=lax`;
  }, [theme]);

  return null;
}
