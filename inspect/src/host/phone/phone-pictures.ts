export const MAX_PICTURES = 5;
export const MAX_PICTURE_BYTES = 5 * 1024 * 1024;

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const BYTES_PER_CHAR = 3 / 4;
const PICTURE_FIELDS = ['mimeType', 'data'];
const RIFF = 'RIFF';
const WEBP = 'WEBP';
const WEBP_FORMAT_AT = 8;

type Picture = { mimeType: string; data: string };

const startsWith = (bytes: Buffer, head: number[]): boolean => head.every((byte, at) => bytes[at] === byte);

const asText = (bytes: Buffer, from: number, to: number): string => bytes.subarray(from, to).toString('latin1');

const SIGNATURES: Record<string, (bytes: Buffer) => boolean> = {
  'image/png': (bytes) => startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  'image/jpeg': (bytes) => startsWith(bytes, [0xff, 0xd8, 0xff]),
  'image/gif': (bytes) => ['GIF87a', 'GIF89a'].includes(asText(bytes, 0, 6)),
  'image/webp': (bytes) => asText(bytes, 0, RIFF.length) === RIFF && asText(bytes, WEBP_FORMAT_AT, WEBP_FORMAT_AT + WEBP.length) === WEBP
};

export const isPictureType = (mimeType: string): boolean => Object.hasOwn(SIGNATURES, mimeType);

const decodedBytes = (data: string): number => Math.floor(data.replace(/=+$/, '').length * BYTES_PER_CHAR);

const vettedPicture = (value: unknown): Picture | null => {
  const picture = value as Record<string, unknown> | null;
  if (typeof picture !== 'object' || picture === null || Object.keys(picture).some((field) => !PICTURE_FIELDS.includes(field))) {
    return null;
  }

  const { mimeType, data } = picture;
  if (typeof mimeType !== 'string' || typeof data !== 'string' || !isPictureType(mimeType) || !BASE64.test(data) || decodedBytes(data) > MAX_PICTURE_BYTES) {
    return null;
  }

  return SIGNATURES[mimeType]!(Buffer.from(data, 'base64')) ? { mimeType, data } : null;
};

export const vettedPictures = (value: unknown): Picture[] | null => {
  if (value === undefined) {
    return [];
  }

  if (!Array.isArray(value) || value.length > MAX_PICTURES) {
    return null;
  }

  const kept = value.map(vettedPicture);

  return kept.every((picture) => picture !== null) ? (kept as Picture[]) : null;
};
