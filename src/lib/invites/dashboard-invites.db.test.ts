import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@/db/client";
import { collectionMembers } from "@/db/schema";
import { acceptInvite, inviteMember } from "@/db/queries/members";
import { aCollection, createTestUser, type TestUser } from "@/test/db/fixtures";
import { dashboardInvites } from "./dashboard-invites";

/**
 * Handing an invite's token to whoever holds the address is only safe once the
 * address is proven, so most of this is about who is *not* told.
 */

let owner: TestUser;
let collectionId: string;

beforeEach(async () => {
  owner = await createTestUser();
  collectionId = (await aCollection({ ownerId: owner.id, name: "Board Games", templateKey: "board_games" })).id;
});

async function invite(email: string, role: "viewer" | "editor" = "editor") {
  return inviteMember({ collectionId, invitedEmail: email, role, invitedBy: owner.id });
}

async function expire() {
  await db
    .update(collectionMembers)
    .set({ invitedAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000) })
    .where(eq(collectionMembers.collectionId, collectionId));
}

describe("dashboardInvites", () => {
  it("shows a confirmed account the invite, with a token that accepts it", async () => {
    const guest = await createTestUser({ verified: true });
    await invite(guest.email);

    const { invites, hiddenCount } = await dashboardInvites(guest);

    expect(hiddenCount).toBe(0);
    expect(invites).toEqual([
      {
        collectionId,
        collectionName: "Board Games",
        templateKey: "board_games",
        ownerName: owner.name,
        role: "editor",
        token: expect.any(String),
      },
    ]);
    expect(await acceptInvite(invites[0].token!, guest.id, guest.email)).toMatchObject({ ok: true });
    // Accepted, it's a collection rather than an invite.
    expect(await dashboardInvites(guest)).toEqual({ invites: [], hiddenCount: 0 });
  });

  it("tells an unconfirmed account only how many there are", async () => {
    // Signing up as someone else's address must not be a way to collect their
    // invites, so nothing here may identify the collection or redeem it.
    const squatter = await createTestUser();
    await invite(squatter.email);

    expect(await dashboardInvites(squatter)).toEqual({ invites: [], hiddenCount: 1 });
  });

  it("still shows an expired invite, without a token", async () => {
    const guest = await createTestUser({ verified: true });
    await invite(guest.email);
    await expire();

    expect((await dashboardInvites(guest)).invites).toMatchObject([{ collectionName: "Board Games", token: null }]);
  });

  it("doesn't send an unconfirmed account looking for an expired link", async () => {
    const guest = await createTestUser();
    await invite(guest.email);
    await expire();

    expect(await dashboardInvites(guest)).toEqual({ invites: [], hiddenCount: 0 });
  });

  it("leaves out invites for other people, and an owner's invite to themselves", async () => {
    const bystander = await createTestUser({ verified: true });
    const self = await createTestUser({ verified: true });
    const own = await aCollection({ ownerId: self.id, name: "Mine" });
    await invite("someone-else@asaph.test");
    await inviteMember({ collectionId: own.id, invitedEmail: self.email, role: "viewer", invitedBy: self.id });

    expect(await dashboardInvites(bystander)).toEqual({ invites: [], hiddenCount: 0 });
    expect(await dashboardInvites(self)).toEqual({ invites: [], hiddenCount: 0 });
  });
});
