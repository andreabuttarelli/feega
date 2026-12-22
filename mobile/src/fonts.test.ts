import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const FONTS_DIR = join(__dirname, '..', 'assets', 'fonts');
const POSTSCRIPT_NAME = 6;
const UTF16_PLATFORMS = [0, 3];

function postscriptNameOf(file: string): string {
  const data = readFileSync(join(FONTS_DIR, file));
  const tables = data.readUInt16BE(4);
  for (let at = 0; at < tables; at++) {
    const record = 12 + 16 * at;
    if (data.toString('latin1', record, record + 4) !== 'name') {
      continue;
    }

    const base = data.readUInt32BE(record + 8);
    const count = data.readUInt16BE(base + 2);
    const strings = base + data.readUInt16BE(base + 4);
    for (let row = 0; row < count; row++) {
      const entry = base + 6 + 12 * row;
      if (data.readUInt16BE(entry + 6) !== POSTSCRIPT_NAME) {
        continue;
      }

      const length = data.readUInt16BE(entry + 8);
      const start = strings + data.readUInt16BE(entry + 10);
      const raw = Buffer.from(data.subarray(start, start + length));

      return UTF16_PLATFORMS.includes(data.readUInt16BE(entry)) ? raw.swap16().toString('utf16le') : raw.toString('latin1');
    }
  }

  return '';
}

describe('bundled fonts', () => {
  it('every weight has its own PostScript name, or iOS shows the first weight for all', () => {
    const names = readdirSync(FONTS_DIR).filter((file) => file.endsWith('.ttf')).map(postscriptNameOf);

    expect(new Set(names).size).toBe(names.length);
  });
});
