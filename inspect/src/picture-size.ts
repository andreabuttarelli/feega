export type Size = { w: number; h: number };

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_HEADER_BYTES = 24;
const GIF_HEADER_BYTES = 10;
const WEBP_HEADER_BYTES = 30;
const WEBP_CHUNK_AT = 12;
const LOSSY_SIZE_AT = 26;
const LOSSLESS_SIZE_AT = 21;
const EXTENDED_SIZE_AT = 24;
const LOSSY_SIZE_MASK = 0x3fff;
const LOSSLESS_BITS = 14;
const LOSSLESS_MASK = (1 << LOSSLESS_BITS) - 1;
const JPEG_START = 0xffd8;
const JPEG_FRAME_HEADER_BYTES = 9;
const JPEG_FRAMES = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
const textAt = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
const uint24At = (data: DataView, at: number) => data.getUint16(at, true) | (data.getUint8(at + 2) << 16);

export function sizeOfPng(bytes: Uint8Array): Size | null {
  if (bytes.length < PNG_HEADER_BYTES || !PNG_MAGIC.every((byte, at) => bytes[at] === byte) || textAt(bytes, 12, 16) !== 'IHDR') {
    return null;
  }
  const data = viewOf(bytes);

  return { w: data.getUint32(16), h: data.getUint32(20) };
}

const WEBP_SIZES: Record<string, (data: DataView) => Size> = {
  'VP8 ': (data) => ({ w: data.getUint16(LOSSY_SIZE_AT, true) & LOSSY_SIZE_MASK, h: data.getUint16(LOSSY_SIZE_AT + 2, true) & LOSSY_SIZE_MASK }),
  VP8L: (data) => {
    const bits = data.getUint32(LOSSLESS_SIZE_AT, true);

    return { w: (bits & LOSSLESS_MASK) + 1, h: ((bits >> LOSSLESS_BITS) & LOSSLESS_MASK) + 1 };
  },
  VP8X: (data) => ({ w: uint24At(data, EXTENDED_SIZE_AT) + 1, h: uint24At(data, EXTENDED_SIZE_AT + 3) + 1 })
};

export function sizeOfWebp(bytes: Uint8Array): Size | null {
  if (bytes.length < WEBP_HEADER_BYTES + 4 || textAt(bytes, 0, 4) !== 'RIFF' || textAt(bytes, 8, 12) !== 'WEBP') {
    return null;
  }
  const sizeOf = WEBP_SIZES[textAt(bytes, WEBP_CHUNK_AT, WEBP_CHUNK_AT + 4)];

  return sizeOf ? sizeOf(viewOf(bytes)) : null;
}

function sizeOfGif(bytes: Uint8Array): Size | null {
  if (bytes.length < GIF_HEADER_BYTES || !textAt(bytes, 0, 6).startsWith('GIF8')) {
    return null;
  }
  const data = viewOf(bytes);

  return { w: data.getUint16(6, true), h: data.getUint16(8, true) };
}

function sizeOfJpeg(bytes: Uint8Array): Size | null {
  if (bytes.length < JPEG_FRAME_HEADER_BYTES || viewOf(bytes).getUint16(0) !== JPEG_START) {
    return null;
  }
  const data = viewOf(bytes);
  for (let at = 2; at + JPEG_FRAME_HEADER_BYTES <= bytes.length; at += 2 + data.getUint16(at + 2)) {
    if (JPEG_FRAMES.has(bytes[at + 1]!)) {
      return { w: data.getUint16(at + 7), h: data.getUint16(at + 5) };
    }
  }

  return null;
}

export const pictureSize = (bytes: Uint8Array): Size | null => sizeOfPng(bytes) ?? sizeOfWebp(bytes) ?? sizeOfGif(bytes) ?? sizeOfJpeg(bytes);
