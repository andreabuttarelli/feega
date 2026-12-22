import { describe, expect, it } from 'vitest';
import { firstSize, pictureSize } from './picture';

const png = (w: number, h: number): Buffer => {
  const head = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(head);
  head.writeUInt32BE(w, 16);
  head.writeUInt32BE(h, 20);

  return head;
};

describe('picture size', () => {
  it('reads a png header', () => {
    expect(pictureSize(png(2000, 2046), 'png')).toEqual({ w: 2000, h: 2046 });
  });

  it('reads an svg viewBox', () => {
    expect(pictureSize(Buffer.from('<svg viewBox="0 0 300 100" xmlns="x"></svg>'), 'svg')).toEqual({ w: 300, h: 100 });
  });

  it('reads a gif header', () => {
    const gif = Buffer.alloc(10);
    gif.write('GIF89a');
    gif.writeUInt16LE(64, 6);
    gif.writeUInt16LE(32, 8);

    expect(pictureSize(gif, 'gif')).toEqual({ w: 64, h: 32 });
  });

  it('gives null for bytes it cannot read', () => {
    expect(pictureSize(Buffer.from('png!'), 'png')).toBeNull();
  });
});

describe('first size', () => {
  it('keeps the proportion with the long side at 480', () => {
    expect(firstSize({ w: 2000, h: 2046 })).toEqual({ w: 469, h: 480 });
    expect(firstSize({ w: 1600, h: 400 })).toEqual({ w: 480, h: 120 });
  });

  it('never enlarges a small picture', () => {
    expect(firstSize({ w: 100, h: 50 })).toEqual({ w: 100, h: 50 });
  });
});
