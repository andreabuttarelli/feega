import { describe, expect, it } from 'vitest';
import { cellsToPixels, indexedBmp } from './bmp';

const bytesOf = (base64: string): Uint8Array => new Uint8Array(Buffer.from(base64, 'base64'));

describe('indexedBmp', () => {
  it('writes a 8 bit bitmap header with the size and palette', () => {
    const bytes = bytesOf(indexedBmp(3, 2, ['#000000', '#ff0000'], new Uint8Array([0, 1, 0, 1, 0, 1])));

    expect(String.fromCharCode(bytes[0], bytes[1])).toBe('BM');
    expect(bytes[18]).toBe(3);
    expect(bytes[22]).toBe(2);
    expect(bytes[28]).toBe(8);
  });

  it('keeps the first palette colour as blue green red', () => {
    const bytes = bytesOf(indexedBmp(1, 1, ['#102030'], new Uint8Array([0])));

    expect([bytes[54], bytes[55], bytes[56]]).toEqual([0x30, 0x20, 0x10]);
  });

  it('stores the bottom row first and pads rows to four bytes', () => {
    const bytes = bytesOf(indexedBmp(3, 2, ['#000000', '#ff0000'], new Uint8Array([0, 0, 0, 1, 1, 1])));
    const start = bytes[10] + (bytes[11] << 8);

    expect([bytes[start], bytes[start + 3]]).toEqual([1, 0]);
    expect(bytes[start + 4]).toBe(0);
  });
});

describe('cellsToPixels', () => {
  it('draws each cell as a square with a gap', () => {
    const pixels = cellsToPixels(new Uint8Array([5, 0]), 2, 1, 4);

    expect(pixels).toHaveLength(8 * 4);
    expect(pixels[0]).toBe(5);
    expect(pixels[3]).toBe(0);
    expect(pixels[3 * 8]).toBe(0);
  });
});
