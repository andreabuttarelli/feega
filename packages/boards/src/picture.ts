export type Natural = { w: number; h: number };

const FIRST_LONG_SIDE = 480;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];

const SVG_VIEWBOX = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/i;

const SVG_SIDES = /<svg[^>]*\swidth\s*=\s*["']([\d.]+)(?:px)?["'][^>]*\sheight\s*=\s*["']([\d.]+)(?:px)?["']/i;

const sized = (w: number, h: number): Natural | null => (w > 0 && h > 0 ? { w, h } : null);

function pngSize(bytes: Buffer): Natural | null {
  const isPng = bytes.length >= 24 && PNG_SIGNATURE.every((byte, at) => bytes[at] === byte);

  return isPng ? sized(bytes.readUInt32BE(16), bytes.readUInt32BE(20)) : null;
}

function gifSize(bytes: Buffer): Natural | null {
  return bytes.length >= 10 && bytes.toString('latin1', 0, 3) === 'GIF' ? sized(bytes.readUInt16LE(6), bytes.readUInt16LE(8)) : null;
}

function jpgSize(bytes: Buffer): Natural | null {
  let at = 2;
  while (at + 9 < bytes.length && bytes[at] === 0xff) {
    const marker = bytes[at + 1];
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame) {
      return sized(bytes.readUInt16BE(at + 7), bytes.readUInt16BE(at + 5));
    }
    at += 2 + bytes.readUInt16BE(at + 2);
  }

  return null;
}

function webpSize(bytes: Buffer): Natural | null {
  if (bytes.length < 30 || bytes.toString('latin1', 8, 12) !== 'WEBP') {
    return null;
  }
  const chunk = bytes.toString('latin1', 12, 16);
  if (chunk === 'VP8X') {
    return sized(1 + bytes.readUIntLE(24, 3), 1 + bytes.readUIntLE(27, 3));
  }
  if (chunk === 'VP8 ') {
    return sized(bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff);
  }
  if (chunk === 'VP8L') {
    const bits = bytes.readUInt32LE(21);

    return sized((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1);
  }

  return null;
}

function svgSize(bytes: Buffer): Natural | null {
  const text = bytes.toString('utf8', 0, 2048);
  const box = SVG_VIEWBOX.exec(text) ?? SVG_SIDES.exec(text);

  return box ? sized(Number(box[1]), Number(box[2])) : null;
}

const READERS: Record<string, (bytes: Buffer) => Natural | null> = { png: pngSize, gif: gifSize, jpg: jpgSize, jpeg: jpgSize, webp: webpSize, svg: svgSize };

export const pictureSize = (bytes: Buffer, ext: string): Natural | null => READERS[ext]?.(bytes) ?? null;

export function firstSize(natural: Natural): Natural {
  const scale = Math.min(1, FIRST_LONG_SIDE / Math.max(natural.w, natural.h));

  return { w: Math.max(1, Math.round(natural.w * scale)), h: Math.max(1, Math.round(natural.h * scale)) };
}

export function sizeAsked(asked: { w?: number; h?: number }, natural: Natural | null, fallback: Natural): Natural {
  if (asked.w && asked.h) {
    return { w: asked.w, h: asked.h };
  }
  if (!natural) {
    return { w: asked.w ?? fallback.w, h: asked.h ?? fallback.h };
  }
  if (asked.w) {
    return { w: asked.w, h: Math.max(1, Math.round((asked.w * natural.h) / natural.w)) };
  }
  if (asked.h) {
    return { w: Math.max(1, Math.round((asked.h * natural.w) / natural.h)), h: asked.h };
  }

  return firstSize(natural);
}
