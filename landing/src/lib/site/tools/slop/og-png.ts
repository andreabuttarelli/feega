import { deflateSync } from 'node:zlib';
import { bandOf } from './score';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
const MAX_SCORE = 100;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const GLYPH_WIDTH = 5;
const GLYPH_ADVANCE = 6;

type Color = readonly [number, number, number];

const BLACK: Color = [0, 0, 0];
const INK: Color = [240, 238, 233];
const MUTED: Color = [138, 135, 128];
const TRACK: Color = [31, 31, 31];
const ORANGE: Color = [255, 81, 0];
const BLUE: Color = [47, 107, 255];

const ROWS = (spec: string): string[] => spec.split(' ');

export const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  ' ': ROWS('..... ..... ..... ..... ..... ..... .....'),
  A: ROWS('.###. #...# #...# ##### #...# #...# #...#'),
  B: ROWS('####. #...# #...# ####. #...# #...# ####.'),
  C: ROWS('.###. #...# #.... #.... #.... #...# .###.'),
  D: ROWS('####. #...# #...# #...# #...# #...# ####.'),
  E: ROWS('##### #.... #.... ####. #.... #.... #####'),
  F: ROWS('##### #.... #.... ####. #.... #.... #....'),
  G: ROWS('.###. #...# #.... #.### #...# #...# .###.'),
  H: ROWS('#...# #...# #...# ##### #...# #...# #...#'),
  I: ROWS('.###. ..#.. ..#.. ..#.. ..#.. ..#.. .###.'),
  J: ROWS('..### ...#. ...#. ...#. ...#. #..#. .##..'),
  K: ROWS('#...# #..#. #.#.. ##... #.#.. #..#. #...#'),
  L: ROWS('#.... #.... #.... #.... #.... #.... #####'),
  M: ROWS('#...# ##.## #.#.# #.#.# #...# #...# #...#'),
  N: ROWS('#...# ##..# #.#.# #..## #...# #...# #...#'),
  O: ROWS('.###. #...# #...# #...# #...# #...# .###.'),
  P: ROWS('####. #...# #...# ####. #.... #.... #....'),
  Q: ROWS('.###. #...# #...# #...# #.#.# #..#. .##.#'),
  R: ROWS('####. #...# #...# ####. #.#.. #..#. #...#'),
  S: ROWS('.#### #.... #.... .###. ....# ....# ####.'),
  T: ROWS('##### ..#.. ..#.. ..#.. ..#.. ..#.. ..#..'),
  U: ROWS('#...# #...# #...# #...# #...# #...# .###.'),
  V: ROWS('#...# #...# #...# #...# #...# .#.#. ..#..'),
  W: ROWS('#...# #...# #...# #.#.# #.#.# ##.## #...#'),
  X: ROWS('#...# #...# .#.#. ..#.. .#.#. #...# #...#'),
  Y: ROWS('#...# #...# .#.#. ..#.. ..#.. ..#.. ..#..'),
  Z: ROWS('##### ....# ...#. ..#.. .#... #.... #####'),
  '0': ROWS('.###. #...# #..## #.#.# ##..# #...# .###.'),
  '1': ROWS('..#.. .##.. ..#.. ..#.. ..#.. ..#.. .###.'),
  '2': ROWS('.###. #...# ....# ...#. ..#.. .#... #####'),
  '3': ROWS('####. ....# ....# .###. ....# ....# ####.'),
  '4': ROWS('...#. ..##. .#.#. #..#. ##### ...#. ...#.'),
  '5': ROWS('##### #.... ####. ....# ....# #...# .###.'),
  '6': ROWS('.###. #.... #.... ####. #...# #...# .###.'),
  '7': ROWS('##### ....# ...#. ..#.. .#... .#... .#...'),
  '8': ROWS('.###. #...# #...# .###. #...# #...# .###.'),
  '9': ROWS('.###. #...# #...# .#### ....# ....# .###.'),
  '/': ROWS('....# ...#. ...#. ..#.. .#... .#... #....'),
  '.': ROWS('..... ..... ..... ..... ..... .##.. .##..'),
  '-': ROWS('..... ..... ..... ##### ..... ..... .....')
};

class Canvas {
  readonly pixels = Buffer.alloc(OG_WIDTH * OG_HEIGHT * 3);

  fill([r, g, b]: Color): void {
    for (let i = 0; i < this.pixels.length; i += 3) {
      this.pixels[i] = r;
      this.pixels[i + 1] = g;
      this.pixels[i + 2] = b;
    }
  }

  rect(x: number, y: number, width: number, height: number, [r, g, b]: Color): void {
    for (let row = Math.max(0, y); row < Math.min(OG_HEIGHT, y + height); row++) {
      for (let col = Math.max(0, x); col < Math.min(OG_WIDTH, x + width); col++) {
        const at = (row * OG_WIDTH + col) * 3;
        this.pixels[at] = r;
        this.pixels[at + 1] = g;
        this.pixels[at + 2] = b;
      }
    }
  }

  text(value: string, x: number, y: number, scale: number, color: Color): number {
    let cursor = x;

    for (const char of value.toUpperCase()) {
      const glyph = GLYPHS[char] ?? GLYPHS[' '];

      glyph.forEach((row, rowIndex) => {
        [...row].forEach((cell, colIndex) => {
          if (cell === '#') {
            this.rect(cursor + colIndex * scale, y + rowIndex * scale, scale, scale, color);
          }
        });
      });
      cursor += GLYPH_ADVANCE * scale;
    }

    return cursor;
  }
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return c >>> 0;
});

const crc32 = (bytes: Buffer): number => {
  let c = 0xffffffff;
  for (const byte of bytes) {
    c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
};

const chunk = (type: string, data: Buffer): Buffer => {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);

  return out;
};

const encodePng = (pixels: Buffer): Buffer => {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(OG_WIDTH, 0);
  header.writeUInt32BE(OG_HEIGHT, 4);
  header[8] = 8;
  header[9] = 2;

  const stride = OG_WIDTH * 3;
  const raw = Buffer.alloc(OG_HEIGHT * (stride + 1));
  for (let row = 0; row < OG_HEIGHT; row++) {
    pixels.copy(raw, row * (stride + 1) + 1, row * stride, (row + 1) * stride);
  }

  return Buffer.concat([PNG_SIGNATURE, chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
};

export function clampScore(raw: string | null): number {
  const value = Math.round(Number(raw));

  return Number.isFinite(value) ? Math.min(MAX_SCORE, Math.max(0, value)) : 0;
}

const MARGIN = 80;
const LOW_SCORE = 25;

export function renderOgPng(score: number): Buffer {
  const canvas = new Canvas();
  const accent = score < LOW_SCORE ? BLUE : ORANGE;
  const barWidth = OG_WIDTH - MARGIN * 2;

  canvas.fill(BLACK);
  canvas.text('AI slop score', MARGIN, 70, 7, MUTED);
  const end = canvas.text(String(score), MARGIN, 150, 26, accent);
  canvas.text('/100', end + 8, 262, 10, MUTED);
  canvas.text(bandOf(score).label, MARGIN, 372, 12, INK);
  canvas.rect(MARGIN, 480, barWidth, 28, TRACK);
  canvas.rect(MARGIN, 480, Math.round((barWidth * score) / MAX_SCORE), 28, accent);
  canvas.text('feega.app/tools/ai-slop-checker', MARGIN, 548, 5, MUTED);

  return encodePng(canvas.pixels);
}
