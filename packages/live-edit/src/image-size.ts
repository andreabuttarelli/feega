import { attributesOf } from './open-tag';

export type ImageSize = { width: number; height: number };

const PNG = [0x89, 0x50, 0x4e, 0x47];
const GIF = [0x47, 0x49, 0x46];
const JPEG = [0xff, 0xd8];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP_TAG = 'WEBP';
const JPEG_FRAME = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
const PLAIN_NUMBER = /^\s*(\d+)\s*$/;

const starts = (bytes: Uint8Array, magic: number[]) => magic.every((b, i) => bytes[i] === b);

function jpegSize(bytes: Uint8Array): ImageSize | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 2;
  while (at + 9 < bytes.length) {
    if (bytes[at] !== 0xff) {
      return null;
    }
    const marker = bytes[at + 1];
    if (JPEG_FRAME.has(marker)) {
      return { height: view.getUint16(at + 5), width: view.getUint16(at + 7) };
    }
    at += 2 + view.getUint16(at + 2);
  }
  return null;
}

function webpSize(bytes: Uint8Array): ImageSize | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const kind = String.fromCharCode(...bytes.slice(12, 16));
  if (String.fromCharCode(...bytes.slice(8, 12)) !== WEBP_TAG || bytes.length < 30) {
    return null;
  }
  if (kind === 'VP8 ') {
    return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
  }
  if (kind === 'VP8L') {
    const bits = view.getUint32(21, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (kind === 'VP8X') {
    return { width: (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16)) + 1, height: (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16)) + 1 };
  }
  return null;
}

export function imageSize(bytes: Uint8Array): ImageSize | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (starts(bytes, PNG) && bytes.length >= 24) {
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (starts(bytes, GIF) && bytes.length >= 10) {
    return { width: view.getUint16(6, true), height: view.getUint16(8, true) };
  }
  if (starts(bytes, JPEG)) {
    return jpegSize(bytes);
  }
  return starts(bytes, RIFF) ? webpSize(bytes) : null;
}

export function aspectKept(text: string, start: number, size: ImageSize): string | null {
  const attributes = attributesOf(text, start);
  const width = attributes.find((a) => a.name === 'width');
  const height = attributes.find((a) => a.name === 'height');
  const wide = Number(PLAIN_NUMBER.exec(width?.value ?? '')?.[1]);
  const tall = height && PLAIN_NUMBER.test(height.value ?? '');
  if (!width || !height || !tall || !wide || size.width === 0) {
    return null;
  }
  const next = String(Math.round((wide * size.height) / size.width));
  return text.slice(0, height.valueStart) + next + text.slice(height.valueEnd);
}
