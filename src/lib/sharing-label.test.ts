import { describe, expect, it } from "vitest";
import { sharingLabel } from "./sharing-label";

describe("sharingLabel", () => {
  it("says private only when nobody but the owner can see it", () => {
    expect(sharingLabel({ shareEnabled: false, isOwner: true, hasMembers: false })).toBe("Private");
  });

  it("tells an owner when someone has access, link or no link", () => {
    expect(sharingLabel({ shareEnabled: false, isOwner: true, hasMembers: true })).toBe("Shared");
  });

  it("never tells a member that a collection shared with them is private", () => {
    expect(sharingLabel({ shareEnabled: false, isOwner: false, hasMembers: true })).toBe("Shared with you");
  });

  it("puts the public link first, for owners and members alike", () => {
    expect(sharingLabel({ shareEnabled: true, isOwner: true, hasMembers: true })).toBe("Public link on");
    expect(sharingLabel({ shareEnabled: true, isOwner: false, hasMembers: true })).toBe("Public link on");
  });
});
