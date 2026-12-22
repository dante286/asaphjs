import { isEmailVerified } from "@/lib/auth/email-verification";
import { inviteExpired, listUnacceptedInvitesFor } from "@/db/queries/members";

export type DashboardInvite = {
  collectionId: string;
  collectionName: string;
  templateKey: string | null;
  ownerName: string;
  role: "viewer" | "editor";
  /** What Accept redeems. Null once expired, when only a fresh invite will do. */
  token: string | null;
};

/**
 * The invites waiting on this account, for the dashboard.
 *
 * An invite is found by address, and signing up doesn't prove an address: anyone
 * could register as someone else's and be handed the token that was meant to
 * reach only their inbox. So the details, and the token with them, go only to a
 * confirmed address. Anyone else gets a count of the live ones, which says to go
 * and find the link they were sent without saying who sent it or for what.
 *
 * Not `mayInvite`'s rule, which waves everyone through where the instance can't
 * send mail. There the owner passes the link on by hand, and that is still the
 * only proof there is.
 */
export async function dashboardInvites(user: {
  id: string;
  email: string;
}): Promise<{ invites: DashboardInvite[]; hiddenCount: number }> {
  const rows = await listUnacceptedInvitesFor(user);
  if (rows.length === 0) return { invites: [], hiddenCount: 0 };

  if (!(await isEmailVerified(user.id))) {
    return { invites: [], hiddenCount: rows.filter((row) => !inviteExpired(row.invitedAt)).length };
  }

  return {
    invites: rows.map(({ invitedAt, inviteToken, role, ...row }) => ({
      ...row,
      role: role as "viewer" | "editor",
      token: inviteExpired(invitedAt) ? null : inviteToken,
    })),
    hiddenCount: 0,
  };
}
