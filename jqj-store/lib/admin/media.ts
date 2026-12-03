export const UPLOAD_MAX_BYTES = 5 * 1024 * 1024;

export type ImageExt = "jpg" | "png" | "webp";

const ACCEPT_LABEL = "Use a JPG, PNG, or WebP image.";

export function sniffImageType(bytes: Uint8Array): ImageExt | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "jpg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }
  return null;
}

export function validateImageUpload(
  bytes: Uint8Array,
): { ok: true; ext: ImageExt } | { ok: false; error: string } {
  if (bytes.byteLength === 0) {
    return { ok: false, error: "Choose an image." };
  }
  if (bytes.byteLength > UPLOAD_MAX_BYTES) {
    return { ok: false, error: "Image must be 5MB or smaller." };
  }
  const ext = sniffImageType(bytes);
  if (!ext) return { ok: false, error: ACCEPT_LABEL };
  return { ok: true, ext };
}

export function clientImageRejection(file: {
  type: string;
  size: number;
}): string | null {
  const type = file.type.trim().toLowerCase();
  if (
    type &&
    type !== "image/jpeg" &&
    type !== "image/png" &&
    type !== "image/webp"
  ) {
    return ACCEPT_LABEL;
  }
  if (file.size > UPLOAD_MAX_BYTES) {
    return "Image must be 5MB or smaller.";
  }
  if (file.size <= 0) return "Choose an image.";
  return null;
}
