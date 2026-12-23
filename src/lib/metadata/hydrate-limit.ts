import { hitRateLimit } from "@/db/queries/auth-rate-limits";

/** Generous for matching a shelf by hand, which is a click or two per item. */
export const HYDRATE_LIMIT = { windowSeconds: 60, max: 60 } as const;

/**
 * Counts one lookup of a chosen candidate against `userId`. Searches have their
 * own limit in the search route; this is the other half of a lookup, which
 * costs several provider calls when it isn't cached. Without it one account
 * could use up the quota and the queue everyone on the instance shares.
 */
export async function hydrateAllowed(userId: string): Promise<boolean> {
  return (await hitRateLimit(`hydrate:user:${userId}`, HYDRATE_LIMIT.windowSeconds)) <= HYDRATE_LIMIT.max;
}
