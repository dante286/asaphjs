import { describe, expect, it } from "vitest";
import { isTheme, parseTheme } from "./theme";

describe("parseTheme", () => {
  it("keeps the three known themes", () => {
    expect(parseTheme("system")).toBe("system");
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
  });

  it("falls back to system for anything else", () => {
    expect(parseTheme(undefined)).toBe("system");
    expect(parseTheme("")).toBe("system");
    expect(parseTheme("Dark")).toBe("system");
    expect(parseTheme("sepia")).toBe("system");
    expect(parseTheme(1)).toBe("system");
  });
});

describe("isTheme", () => {
  it("narrows only exact values", () => {
    expect(isTheme("dark")).toBe(true);
    expect(isTheme("dark ")).toBe(false);
    expect(isTheme(null)).toBe(false);
  });
});
