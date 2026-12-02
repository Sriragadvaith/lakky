export class BodyError extends Error {
  constructor(readonly status: 400 | 413 | 415) {
    super("Invalid request body");
  }
}

async function readBody(request: Request, mediaType: string, limit: number) {
  const type = request.headers.get("content-type");
  if (type?.split(";", 1)[0].trim().toLowerCase() !== mediaType) throw new BodyError(415);
  if (Number(request.headers.get("content-length")) > limit) throw new BodyError(413);
  if (!request.body) throw new BodyError(400);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel().catch(() => {});
        throw new BodyError(413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new Response(bytes, { headers: { "content-type": type } });
}

export async function readJson(request: Request, limit: number): Promise<unknown> {
  const body = await readBody(request, "application/json", limit);
  try { return await body.json(); }
  catch { throw new BodyError(400); }
}

export async function readMultipart(request: Request, limit: number) {
  const body = await readBody(request, "multipart/form-data", limit);
  try { return await body.formData(); }
  catch { throw new BodyError(400); }
}
