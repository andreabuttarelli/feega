import { describe, expect, it } from 'vitest';
import { aspectKept, imageSize } from './image-size';

const png = (w: number, h: number) => {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, w);
  view.setUint32(20, h);
  return bytes;
};

const gif = (w: number, h: number) => {
  const bytes = new Uint8Array(10);
  bytes.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]);
  new DataView(bytes.buffer).setUint16(6, w, true);
  new DataView(bytes.buffer).setUint16(8, h, true);
  return bytes;
};

const jpeg = (w: number, h: number) => {
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 0, 0, 0, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  const view = new DataView(bytes.buffer);
  view.setUint16(7, h);
  view.setUint16(9, w);
  return bytes;
};

const webp = (w: number, h: number) => {
  const bytes = new Uint8Array(30);
  bytes.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);
  new DataView(bytes.buffer).setUint16(26, w, true);
  new DataView(bytes.buffer).setUint16(28, h, true);
  return bytes;
};

describe('imageSize', () => {
  it('reads png, gif, jpeg and webp', () => {
    expect([png(800, 600), gif(40, 30), jpeg(1200, 900), webp(640, 480)].map(imageSize)).toEqual([
      { width: 800, height: 600 },
      { width: 40, height: 30 },
      { width: 1200, height: 900 },
      { width: 640, height: 480 }
    ]);
  });

  it('gives up on bytes it does not know', () => {
    expect(imageSize(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});

describe('aspectKept', () => {
  const SOURCE = '<Image src="/a.jpg" width={800} height={600} alt="" />\n';

  it('keeps the width and rescales the height to the new aspect', () => {
    expect(aspectKept(SOURCE, 0, { width: 1000, height: 500 })).toBe('<Image src="/a.jpg" width={800} height={400} alt="" />\n');
  });

  it('keeps quoted numbers quoted', () => {
    expect(aspectKept('<img src="/a.jpg" width="100" height="100">\n', 0, { width: 200, height: 100 })).toBe('<img src="/a.jpg" width="100" height="50">\n');
  });

  it('leaves an element without both dimensions alone', () => {
    expect(aspectKept('<Image src="/a.jpg" width={800} alt="" />\n', 0, { width: 1, height: 1 })).toBeNull();
  });

  it('leaves dimensions that come from an expression alone', () => {
    expect(aspectKept('<Image src="/a.jpg" width={w} height={600} />\n', 0, { width: 1, height: 1 })).toBeNull();
  });
});
