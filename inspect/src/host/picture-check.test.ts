import { describe, expect, it } from 'vitest';
import { PictureFault, pictureFault } from './picture-check';

const png = (w: number, h: number) => {
  const head = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(head);
  head.writeUInt32BE(13, 8);
  head.write('IHDR', 12, 'ascii');
  head.writeUInt32BE(w, 16);
  head.writeUInt32BE(h, 20);

  return Buffer.concat([head, Buffer.alloc(32)]);
};

const webpLossy = (w: number, h: number) => {
  const buf = Buffer.alloc(40);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(32, 4);
  buf.write('WEBPVP8 ', 8, 'ascii');
  buf.writeUInt16LE(w, 26);
  buf.writeUInt16LE(h, 28);

  return buf;
};

describe('pictureFault', () => {
  it('accepts a png and a webp that have a size', () => {
    expect(pictureFault(png(1280, 800))).toBeNull();
    expect(pictureFault(webpLossy(1280, 800))).toBeNull();
  });

  it('reports a file that is not there', () => {
    expect(pictureFault(null)).toBe(PictureFault.Missing);
  });

  it('reports a file with no bytes', () => {
    expect(pictureFault(Buffer.alloc(0))).toBe(PictureFault.Empty);
  });

  it('reports bytes that are not an image', () => {
    expect(pictureFault(Buffer.from('<html>not an image</html>'))).toBe(PictureFault.Unreadable);
  });

  it('reports an image with no width or height', () => {
    expect(pictureFault(png(0, 800))).toBe(PictureFault.Unreadable);
    expect(pictureFault(webpLossy(1280, 0))).toBe(PictureFault.Unreadable);
  });
});
