export enum PictureMime {
  Png = 'image/png',
  Jpeg = 'image/jpeg',
  Webp = 'image/webp',
  Gif = 'image/gif'
}

export enum PictureFault {
  TooLarge = 'too_large',
  Unsupported = 'unsupported'
}

export type PictureRead = { ok: true; mime: PictureMime } | { ok: false; fault: PictureFault };

const MEGABYTE = 1024 * 1024;

export const MAX_PICTURES = 4;
export const MAX_PICTURE_BYTES = 4 * MEGABYTE;
export const MAX_REQUEST_BYTES = MAX_PICTURE_BYTES;
export const PICTURE_TTL_MS = 24 * 60 * 60 * 1000;
export const PICTURE_MAX_EDGE = 1568;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const WEBP_FORMAT_AT = 8;

const starts = (bytes: Uint8Array, offset: number, signature: readonly number[]): boolean => signature.every((byte, at) => bytes[offset + at] === byte);

const ascii = (bytes: Uint8Array, from: number, to: number): string => String.fromCharCode(...bytes.subarray(from, to));

const KINDS: { mime: PictureMime; matches: (bytes: Uint8Array) => boolean }[] = [
  { mime: PictureMime.Png, matches: (bytes) => starts(bytes, 0, PNG_SIGNATURE) },
  { mime: PictureMime.Jpeg, matches: (bytes) => starts(bytes, 0, JPEG_SIGNATURE) },
  { mime: PictureMime.Gif, matches: (bytes) => ascii(bytes, 0, 6) === 'GIF87a' || ascii(bytes, 0, 6) === 'GIF89a' },
  { mime: PictureMime.Webp, matches: (bytes) => ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, WEBP_FORMAT_AT, WEBP_FORMAT_AT + 4) === 'WEBP' }
];

export function sniffPicture(bytes: Uint8Array): PictureMime | null {
  return KINDS.find((kind) => kind.matches(bytes))?.mime ?? null;
}

export function readPicture(bytes: Uint8Array): PictureRead {
  if (bytes.length > MAX_PICTURE_BYTES) {
    return { ok: false, fault: PictureFault.TooLarge };
  }

  const mime = sniffPicture(bytes);

  return mime ? { ok: true, mime } : { ok: false, fault: PictureFault.Unsupported };
}

export const isPictureMime = (value: unknown): value is PictureMime => Object.values(PictureMime).includes(value as PictureMime);
