export const maxPhotos = 3;
export const maxPhotoBytes = 180 * 1024;
export const maxSubmissionBytes = maxPhotos * maxPhotoBytes / 3 * 4 + 8192;

// Keep only the segments produced by a baseline JPEG encoder. In particular,
// discard metadata such as EXIF locations and reject arbitrary trailing bytes.
function cleanJpeg(bytes: Buffer): Uint8Array<ArrayBuffer> | null {
  if (bytes.length < 12 || bytes.readUInt16BE(0) !== 0xffd8) return null;
  const segments: Uint8Array[] = [bytes.subarray(0, 2)];
  let frame = false;
  for (let start = 2; start + 4 <= bytes.length;) {
    if (bytes[start] !== 0xff) return null;
    const marker = bytes[start + 1];
    const size = bytes.readUInt16BE(start + 2);
    const end = start + 2 + size;
    if (size < 2 || end > bytes.length) return null;
    if (marker === 0xc0) {
      if (frame || size < 11 || bytes[start + 4] !== 8) return null;
      const height = bytes.readUInt16BE(start + 5);
      const width = bytes.readUInt16BE(start + 7);
      const components = bytes[start + 9];
      if (!width || !height || width > 1200 || height > 1200 || components !== 3 || size !== 8 + 3 * components) return null;
      frame = true;
    }
    if (marker === 0xda) {
      if (!frame || size !== 12) return null;
      for (let scan = end; scan + 1 < bytes.length; scan++) {
        if (bytes[scan] !== 0xff) continue;
        const next = bytes[++scan];
        if (!next || (next >= 0xd0 && next <= 0xd7)) continue;
        if (next !== 0xd9 || scan !== bytes.length - 1) return null;
        segments.push(bytes.subarray(start));
        return Uint8Array.from(Buffer.concat(segments));
      }
      return null;
    }
    if (marker === 0xc0 || marker === 0xc4 || marker === 0xdb || marker === 0xdd) {
      segments.push(bytes.subarray(start, end));
    } else if (!((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe)) {
      return null;
    }
    start = end;
  }
  return null;
}

export function readPhotos(value: unknown) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > maxPhotos) return null;
  const photos: Uint8Array<ArrayBuffer>[] = [];
  for (const photo of value) {
    if (typeof photo !== "string" || photo.length > 4 * Math.ceil(maxPhotoBytes / 3) ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(photo)) return null;
    const bytes = Buffer.from(photo, "base64");
    const jpeg = bytes.length <= maxPhotoBytes && bytes.toString("base64") === photo ? cleanJpeg(bytes) : null;
    if (!jpeg) return null;
    photos.push(jpeg);
  }
  return photos;
}

export const photoIdsSql = (review: string) => `(SELECT group_concat(p.id ORDER BY p.position)
  FROM review_photos p WHERE p.review_id = ${review}) AS photo_ids`;

export function photoResponse(row: { image: number[] | ArrayBuffer } | null) {
  if (!row) return new Response(null, { status: 404, headers: { "Cache-Control": "private, no-store" } });
  const image = row.image instanceof ArrayBuffer ? row.image : Uint8Array.from(row.image);
  return new Response(image, { headers: {
    "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
  } });
}
