import { NextResponse } from "next/server";
import { isGuardResponse, requireRole } from "@/lib/auth/api-guard";
import { getItem, patchItem, type PatchResult } from "@/db/queries/items";
import { readCappedBody } from "@/lib/api/capped-body";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB } from "@/lib/uploads/limits";
import { deleteUpload } from "@/lib/uploads/files";
import { releaseUploads } from "@/db/queries/uploads";
import { saveUpload } from "@/lib/uploads/store";

// Multipart framing adds a little on top of the file itself; the authoritative
// check is on the decoded part below.
const MAX_REQUEST_BYTES = MAX_UPLOAD_BYTES + 64 * 1024;

function patchFailure(result: Exclude<PatchResult, { ok: true }>) {
  if (result.reason === "conflict") {
    return NextResponse.json(
      { error: "This item changed elsewhere.", current: result.current },
      { status: 409 },
    );
  }
  return NextResponse.json({ error: "Item not found." }, { status: 404 });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; itemId: string }> },
) {
  const { id, itemId } = await params;
  const guard = await requireRole(request, id, ["owner", "editor"]);
  if (isGuardResponse(guard)) return guard;

  const item = await getItem(itemId);
  if (!item || item.collectionId !== id) {
    return NextResponse.json({ error: "Item not found." }, { status: 404 });
  }

  const body = await readCappedBody(request, MAX_REQUEST_BYTES);
  if (!body) {
    return NextResponse.json({ error: `Photos are capped at ${MAX_UPLOAD_MB}MB.` }, { status: 413 });
  }

  // Parsed from the capped bytes, with the header that carries the boundary.
  const form = await new Response(body, {
    headers: { "content-type": request.headers.get("content-type") ?? "" },
  })
    .formData()
    .catch(() => null);
  const photo = form?.get("photo");
  if (!(photo instanceof File) || photo.size === 0) {
    return NextResponse.json({ error: "No photo in the request." }, { status: 400 });
  }
  if (photo.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json({ error: `Photos are capped at ${MAX_UPLOAD_MB}MB.` }, { status: 413 });
  }

  const saved = await saveUpload(new Uint8Array(await photo.arrayBuffer()));
  if (!saved) {
    return NextResponse.json(
      { error: "That file isn't a readable JPEG, PNG, WebP, GIF, or AVIF image." },
      { status: 415 },
    );
  }

  let result: PatchResult;
  try {
    result = await patchItem(id, itemId, { coverUrl: saved }, request.headers.get("if-match") ?? undefined);
  } catch (err) {
    // Nothing points at the new file yet, so it must not outlive the failure.
    await deleteUpload(saved);
    throw err;
  }
  if (!result.ok) {
    // The row moved out from under us — don't leave the bytes orphaned on disk.
    await deleteUpload(saved);
    return patchFailure(result);
  }

  // The cover the row held at the moment of the write, not the one read above:
  // two uploads without If-Match would otherwise both release the same old
  // file and orphan whichever new one lost the race. No-op unless that cover
  // was itself an upload, and kept if another item still shows it.
  await releaseUploads([result.previousCoverUrl]);
  return NextResponse.json(result.item);
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; itemId: string }> },
) {
  const { id, itemId } = await params;
  const guard = await requireRole(request, id, ["owner", "editor"]);
  if (isGuardResponse(guard)) return guard;

  const item = await getItem(itemId);
  if (!item || item.collectionId !== id) {
    return NextResponse.json({ error: "Item not found." }, { status: 404 });
  }

  const result = await patchItem(id, itemId, { coverUrl: null }, request.headers.get("if-match") ?? undefined);
  if (!result.ok) return patchFailure(result);

  await releaseUploads([result.previousCoverUrl]);
  return NextResponse.json(result.item);
}
