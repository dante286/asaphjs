import { NextResponse } from "next/server";
import { readCappedBody } from "./capped-body";

/** An escaped NUL, but not an escaped backslash followed by "u0000". */
const ESCAPED_NUL = /(?<!\\)(?:\\\\)*\\u0000/;

/**
 * Route handlers have no body size limit of their own (Server Actions have
 * `serverActions.bodySizeLimit`), so a JSON endpoint that calls
 * `request.json()` will buffer and parse whatever it's sent. This reads at most
 * `maxBytes`, and answers 413 or 400 in the endpoint's own words.
 *
 * A NUL character is valid JSON, but Postgres can't store one in text or jsonb,
 * so it's refused here rather than as a failed query.
 *
 * Returns the parsed value, or the response to send instead.
 */
export async function readJsonBody(
  request: Request,
  maxBytes: number,
): Promise<{ ok: true; value: unknown } | { ok: false; response: NextResponse }> {
  const refuse = (error: string, status: number) => ({
    ok: false as const,
    response: NextResponse.json({ error }, { status }),
  });

  const bytes = await readCappedBody(request, maxBytes);
  if (!bytes) return refuse("That request is too large.", 413);
  const text = new TextDecoder().decode(bytes);
  if (ESCAPED_NUL.test(text)) return refuse("That request contains a character that can't be saved.", 400);

  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return refuse("That request isn't valid JSON.", 400);
  }
}
