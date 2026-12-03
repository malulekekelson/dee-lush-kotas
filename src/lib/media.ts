// R2 media helpers: public URL building + upload validation.

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const IMAGE_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;
export type ImageMime = keyof typeof IMAGE_TYPES;

/** Keys we create are always menu/<uuid>.<ext>; anything else is rejected by the media route. */
export const MEDIA_KEY_PATTERN = /^menu\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

export function mediaUrl(key: string | null, baseUrl?: string | null): string | null {
  if (!key) return null;
  const base = (baseUrl ?? "").trim().replace(/\/+$/, "");
  return base ? `${base}/${key}` : `/media/${key}`;
}

/** Detects the real image type from magic bytes (don't trust the browser-supplied MIME type). */
export function sniffImageType(bytes: Uint8Array): ImageMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return "image/png";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && // RIFF
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50 // WEBP
  ) return "image/webp";
  return null;
}
