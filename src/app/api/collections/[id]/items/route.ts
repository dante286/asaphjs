import { NextResponse } from "next/server";
import { z } from "zod";
import { isGuardResponse, requireRole } from "@/lib/auth/api-guard";
import { createItem, listItems, stripItemsForPublic, verifiedIsPrivate } from "@/db/queries/items";
import { getCollectionById } from "@/db/queries/collections";
import { readJsonBody } from "@/lib/api/json-body";
import { ITEM_BODY_MAX_BYTES, itemBorrower, itemNotes, itemTitle, itemValues } from "@/lib/api/item-input";
import { getProvider } from "@/lib/metadata/providers";
import { resolveLookupConfig } from "@/lib/metadata/lookup-config";
import { hydrateAllowed } from "@/lib/metadata/hydrate-limit";
import { mirrorCover } from "@/lib/metadata/cover-mirror";
import { deleteUpload } from "@/lib/uploads/files";
import type { ExternalRef } from "@/types";

/** Far past any real collection, and small enough that the offset stays a valid one. */
const MAX_PAGE = 1_000_000;

/**
 * The create dialog sends a whole item, not just a title. `match` is the
 * provider candidate it previewed against: only the source id is taken from the
 * client — the cover and the provenance stamp are re-read server-side, so a
 * forged body can't point an item's cover at an arbitrary URL.
 */
const newItemSchema = z.object({
  title: itemTitle,
  values: itemValues.optional(),
  verified: z.boolean().optional(),
  borrower: itemBorrower.optional(),
  notes: itemNotes.optional(),
  match: z.object({ sourceId: z.string().min(1).max(200) }).optional(),
});

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const guard = await requireRole(request, id, ["owner", "editor", "viewer", "public"]);
  if (isGuardResponse(guard)) return guard;

  const url = new URL(request.url);
  // Postgres refuses a NUL character in text, and no title can contain one.
  const q = url.searchParams.get("q")?.replaceAll("\0", "") || undefined;
  // Anything that isn't a positive whole number is the first page, rather than
  // a NaN or negative offset reaching the query.
  const requestedPage = Number(url.searchParams.get("page") ?? "1");
  const page =
    Number.isInteger(requestedPage) && requestedPage > 0 && requestedPage <= MAX_PAGE ? requestedPage : 1;

  // A request carrying a share token is asking for the public view, so it gets
  // the public projection even from someone signed in with more access: the
  // owner opening their own `/s/:token` link sees what a stranger would.
  const publicFields =
    guard.role === "public" || url.searchParams.has("token") ? ((await getCollectionById(id))?.fields ?? []) : null;

  // A filter on something the projection hides would give it away by which rows
  // come back, so those filters don't exist for the public view.
  const verifiedOnly =
    url.searchParams.get("verifiedOnly") === "1" && !(publicFields && verifiedIsPrivate(publicFields));
  const lentOnly = url.searchParams.get("lentOnly") === "1" && !publicFields;

  const result = await listItems({ collectionId: id, q, verifiedOnly, lentOnly, page });

  return NextResponse.json(
    publicFields ? { ...result, rows: stripItemsForPublic(result.rows, publicFields) } : result,
  );
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const guard = await requireRole(request, id, ["owner", "editor"]);
  if (isGuardResponse(guard)) return guard;

  const body = await readJsonBody(request, ITEM_BODY_MAX_BYTES);
  if (!body.ok) return body.response;
  const parsed = newItemSchema.safeParse(body.value);
  if (!parsed.success) {
    const onTitle = parsed.error.issues.some((issue) => issue.path[0] === "title");
    return NextResponse.json(
      { error: onTitle ? "Title is required." : "That item couldn't be saved as sent." },
      { status: 400 },
    );
  }

  const { match, ...draft } = parsed.data;
  let coverUrl: string | null = null;
  let externalRef: ExternalRef | null = null;

  if (match) {
    const collection = await getCollectionById(id);
    const lookup = collection ? resolveLookupConfig(collection) : null;
    if (!lookup) {
      return NextResponse.json({ error: "This collection has no metadata provider configured." }, { status: 400 });
    }

    try {
      if (!(await hydrateAllowed(guard.userId!))) throw new Error("Too many lookups in a minute.");
      // Cached by the dialog's own preview of this candidate, so in the normal
      // flow this is a DB read rather than another call against the free tier.
      const hydrated = await getProvider(lookup.key).hydrate(match.sourceId);
      if (typeof hydrated.coverUrl === "string") {
        // Serve the art ourselves when we can; fall back to the provider's URL.
        coverUrl = (await mirrorCover(hydrated.coverUrl)) ?? hydrated.coverUrl;
      }
      externalRef = { source: lookup.key, id: match.sourceId, fetchedAt: new Date().toISOString() };
    } catch (err) {
      // The values this match filled in are in the body already — the owner
      // reviewed them in the dialog — so a provider that has gone away costs the
      // cover art and the provenance link, not the whole draft. The item lands
      // unmatched and the detail page's lookup panel can link it later.
      console.error("Metadata lookup failed while creating an item", err);
    }
  }

  let item: Awaited<ReturnType<typeof createItem>>;
  try {
    item = await createItem({ collectionId: id, ...draft, coverUrl, externalRef });
  } catch (err) {
    // A mirrored cover is a file nothing references until this row exists.
    await deleteUpload(coverUrl);
    throw err;
  }
  return NextResponse.json(item, { status: 201 });
}
