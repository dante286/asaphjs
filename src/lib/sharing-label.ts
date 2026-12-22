/**
 * The short answer to "who can see this collection?", for the dashboard card
 * and the collection header, so the two can't disagree.
 *
 * "Private" means nobody but the owner. The public link comes first because it's
 * the widest exposure: with it on, anyone holding the address can look, whoever
 * else was invited.
 */
export function sharingLabel(params: {
  shareEnabled: boolean;
  isOwner: boolean;
  /** Someone has accepted an invite. A pending one grants nothing, so it doesn't count. */
  hasMembers: boolean;
}): "Public link on" | "Shared with you" | "Shared" | "Private" {
  if (params.shareEnabled) return "Public link on";
  if (!params.isOwner) return "Shared with you";
  return params.hasMembers ? "Shared" : "Private";
}
