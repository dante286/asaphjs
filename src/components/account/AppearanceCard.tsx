"use client";

import { useState, useTransition } from "react";
import { Blueprint } from "@/components/ui/Blueprint";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { updateThemeAction } from "@/actions/account";
import type { Theme } from "@/lib/theme";

const OPTIONS: { value: Theme; label: string }[] = [
  { value: "system", label: "Match system" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/**
 * Applies on click, with no save button: the page switches at once, and the
 * action stores it on the account behind that. A failed save puts the page
 * back, so what's on screen is always what's saved.
 */
export function AppearanceCard({ theme: saved }: { theme: Theme }) {
  const [theme, setTheme] = useState(saved);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function choose(next: Theme) {
    const previous = theme;
    setTheme(next);
    setError(null);
    document.documentElement.dataset.theme = next;
    startTransition(async () => {
      const result = await updateThemeAction(next).catch(() => ({ error: "Couldn't save your theme." }));
      if (result?.error) {
        setTheme(previous);
        document.documentElement.dataset.theme = previous;
        setError(result.error);
      }
    });
  }

  return (
    <Blueprint
      style={{
        padding: 18,
        display: "flex",
        justifyContent: "space-between",
        gap: 14,
        flexWrap: "wrap",
        alignItems: "center",
        fontSize: 13,
        marginBottom: 26,
      }}
    >
      <span>
        Theme for this account, on every device you sign in on.
        {pending && (
          <span style={{ marginLeft: 8, color: "color-mix(in srgb, var(--color-text) 55%, transparent)" }}>
            Saving…
          </span>
        )}
        {error && <span style={{ display: "block", marginTop: 4, color: "var(--color-danger)" }}>{error}</span>}
      </span>
      <SegmentedControl name="theme" value={theme} onChange={choose} options={OPTIONS} />
    </Blueprint>
  );
}
