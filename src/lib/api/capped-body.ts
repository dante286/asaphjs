/**
 * Reads a body, giving up as soon as it passes `maxBytes`: null means it did.
 *
 * `Content-Length` alone can't enforce a cap, because a chunked body doesn't
 * declare one, and `request.text()` or `.formData()` would hold all of it in
 * memory before anything could measure it.
 */
export async function readCappedBody(
  source: { headers: Headers; body: ReadableStream<Uint8Array> | null },
  maxBytes: number,
): Promise<Uint8Array<ArrayBuffer> | null> {
  if (Number(source.headers.get("content-length") ?? 0) > maxBytes) return null;
  if (!source.body) return new Uint8Array();

  const reader = source.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      // Not awaited: the answer doesn't depend on the sender acknowledging it.
      void reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}
