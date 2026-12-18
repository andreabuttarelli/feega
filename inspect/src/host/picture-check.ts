export enum PictureFault {
  Missing = 'missing',
  Empty = 'empty',
  Unreadable = 'unreadable'
}

type Size = { w: number; h: number };

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_HEADER_BYTES = 24;
const WEBP_HEADER_BYTES = 30;
const WEBP_CHUNK_AT = 12;
const LOSSY_SIZE_AT = 26;
const LOSSLESS_SIZE_AT = 21;
const EXTENDED_SIZE_AT = 24;
const LOSSY_SIZE_MASK = 0x3fff;
const LOSSLESS_BITS = 14;
const LOSSLESS_MASK = (1 << LOSSLESS_BITS) - 1;

const sizeOfPng = (bytes: Buffer): Size | null => (bytes.length >= PNG_HEADER_BYTES && bytes.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC) && bytes.toString('ascii', 12, 16) === 'IHDR' ? { w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) } : null);

const WEBP_SIZES: Record<string, (bytes: Buffer) => Size> = {
  'VP8 ': (bytes) => ({ w: bytes.readUInt16LE(LOSSY_SIZE_AT) & LOSSY_SIZE_MASK, h: bytes.readUInt16LE(LOSSY_SIZE_AT + 2) & LOSSY_SIZE_MASK }),
  VP8L: (bytes) => {
    const bits = bytes.readUInt32LE(LOSSLESS_SIZE_AT);

    return { w: (bits & LOSSLESS_MASK) + 1, h: ((bits >> LOSSLESS_BITS) & LOSSLESS_MASK) + 1 };
  },
  VP8X: (bytes) => ({ w: bytes.readUIntLE(EXTENDED_SIZE_AT, 3) + 1, h: bytes.readUIntLE(EXTENDED_SIZE_AT + 3, 3) + 1 })
};

function sizeOfWebp(bytes: Buffer): Size | null {
  if (bytes.length < WEBP_HEADER_BYTES + 4 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
    return null;
  }
  const sizeOf = WEBP_SIZES[bytes.toString('ascii', WEBP_CHUNK_AT, WEBP_CHUNK_AT + 4)];

  return sizeOf ? sizeOf(bytes) : null;
}

export function pictureFault(bytes: Buffer | null): PictureFault | null {
  if (bytes === null) {
    return PictureFault.Missing;
  }
  if (bytes.length === 0) {
    return PictureFault.Empty;
  }
  const size = sizeOfPng(bytes) ?? sizeOfWebp(bytes);

  return size && size.w > 0 && size.h > 0 ? null : PictureFault.Unreadable;
}
