export function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function readBody(request: Request, maxBytes: number) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing body");
  const result = new Uint8Array(maxBytes);
  let offset = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return result.subarray(0, offset);
    if (offset + value.byteLength > maxBytes) {
      await reader.cancel();
      throw new Error("Body exceeds limit");
    }
    result.set(value, offset);
    offset += value.byteLength;
  }
}

export async function readJson(request: Request, maxBytes = 8192): Promise<Record<string, unknown>> {
  const value: unknown = JSON.parse(new TextDecoder().decode(await readBody(request, maxBytes)));
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid JSON");
  return value as Record<string, unknown>;
}

export const field = (value: unknown) => typeof value === "string" ? value.trim() : "";
