import { AcceptInviteButton } from "@/components/auth/AcceptInviteButton";
import { Blueprint } from "@/components/ui/Blueprint";
import { collectionTitle } from "@/lib/collection-title";
import type { DashboardInvite } from "@/lib/invites/dashboard-invites";

/**
 * A collection someone shared that hasn't been accepted yet, in the grid beside
 * the ones that have. Not a link, and no counts: until it's accepted there's
 * nothing this account may open or see.
 */
export function InviteCard({ invite }: { invite: DashboardInvite }) {
  return (
    <Blueprint
      className="card"
      style={{ padding: 16, gap: 12, borderStyle: "dashed", display: "flex", flexDirection: "column" }}
    >
      <div>
        <div className="card-kicker">{invite.templateKey ?? "Custom"}</div>
        <div className="card-title" style={{ fontSize: 22, marginTop: 2 }}>
          {collectionTitle(invite.collectionName, invite.ownerName)}
        </div>
      </div>
      <div style={{ fontSize: 13, color: "color-mix(in srgb, var(--color-text) 60%, transparent)" }}>
        {invite.token
          ? `You're invited to ${invite.role === "editor" ? "view and edit" : "view"} this collection.`
          : `This invite has expired. Ask ${invite.ownerName} to invite you again.`}
      </div>
      {invite.token && (
        <div style={{ marginTop: "auto" }}>
          <AcceptInviteButton token={invite.token} />
        </div>
      )}
    </Blueprint>
  );
}
