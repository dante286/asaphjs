import { headers } from "next/headers";
import { trustedLinkOrigin } from "@/lib/auth/link-origin";

const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:|$)/;

/**
 * The origin this request actually arrived on, for links that have to be
 * absolute because someone is going to paste them somewhere else.
 *
 * Read from the request rather than from a `NEXT_PUBLIC_*` origin: those are
 * inlined into the client bundle at build time (see the Dockerfile, which takes
 * no build arguments for exactly this reason), so an image built for one host
 * and served from another would hand out share links pointing at the wrong
 * place. And rather than `window.location.origin`, which
 * is only knowable on the client — a component that branches on `typeof window`
 * renders one thing on the server and another after hydration, which is exactly
 * the mismatch this replaced.
 *
 * `x-forwarded-*` come first for the reverse-proxy case; the scheme falls back
 * to http only for loopback, since anything else reachable by name should be
 * https and a wrong guess here ends up in someone's clipboard.
 */
export async function requestOrigin(): Promise<string> {
  const requestHeaders = await headers();
  const host =
    requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const isLoopback = LOOPBACK_HOST.test(host);
  const proto = requestHeaders.get("x-forwarded-proto") ?? (isLoopback ? "http" : "https");

  return `${proto}://${host}`;
}

/**
 * The origin for a collection invite's link. It's emailed from the operator's
 * server, so where it points should be theirs to say and not the request's:
 * `BETTER_AUTH_URL` when it's set (see `trustedLinkOrigin`).
 *
 * Except when that's a loopback address, which is what the Compose file ships
 * with. On an instance whose operator never changed it, a link to localhost
 * would reach nobody, so the request's own host is used, as with it unset.
 */
export async function inviteLinkOrigin(): Promise<string> {
  const trusted = trustedLinkOrigin();
  return trusted && !LOOPBACK_HOST.test(new URL(trusted).host) ? trusted : requestOrigin();
}
