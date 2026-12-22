/**
 * What to call a collection in front of a particular person. Two people can each
 * have a "Comics", so one that's someone else's carries their name. Always, not
 * only when the names clash: a title that changed because you made or renamed a
 * collection of your own would be harder to recognise, not easier.
 *
 * Display only. The stored name, and the address made from it, stay the owner's.
 *
 * `sharedBy` is null for your own.
 */
export function collectionTitle(name: string, sharedBy: string | null | undefined): string {
  const owner = sharedBy?.trim();
  return owner ? `${name} - Shared by ${owner}` : name;
}
