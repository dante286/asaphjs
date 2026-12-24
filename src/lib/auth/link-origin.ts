/**
 * Where links that carry a credential point: the origin of `BETTER_AUTH_URL`,
 * or `null` when it's unset or isn't an http(s) URL. Password reset links and
 * registration invite links use it, and refuse to be sent without it.
 *
 * Deliberately *not* `requestOrigin()`, which share links use. That reads `Host` and `X-Forwarded-Host`, and whoever sends the request
 * chooses those. Ask for a reset of someone else's address with a forged host,
 * or invite them to register with one, and they receive a real token on a link
 * to your domain — one click and you hold their account, or register as them.
 * The origin has to come from the operator, and `BETTER_AUTH_URL` is the one
 * they already set.
 *
 * Collection invites prefer it too, but can do without (`inviteLinkOrigin`). Their
 * token only works for an account that already exists, but the link still goes
 * out in mail from the operator's server, and shouldn't be the inviter's to aim.
 *
 * Read per call, like `emailConfigured()`, so tests can stub it.
 */
export function trustedLinkOrigin(): string | null {
  const raw = process.env.BETTER_AUTH_URL?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url.origin : null;
  } catch {
    return null;
  }
}
