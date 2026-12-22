import { describe, expect, it } from "vitest";
import { collectionTitle } from "./collection-title";

describe("collectionTitle", () => {
  it("leaves your own collection's name alone", () => {
    expect(collectionTitle("Comics", null)).toBe("Comics");
  });

  it("names the owner of someone else's", () => {
    expect(collectionTitle("Comics", "Demo Two")).toBe("Comics - Shared by Demo Two");
  });

  it("doesn't trail off when the owner has a blank name", () => {
    expect(collectionTitle("Comics", " ")).toBe("Comics");
  });
});
