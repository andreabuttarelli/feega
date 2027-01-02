import { describe, expect, it } from 'vitest';
import { MAX_PICTURE_BYTES, PictureFault, PictureMime, readPicture, sniffPicture } from './picture';

const text = (value: string): Uint8Array => new TextEncoder().encode(value);
const concat = (...parts: (number[] | Uint8Array)[]): Uint8Array => Uint8Array.from(parts.flatMap((part) => [...part]));

const PNG = concat([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], [1, 2, 3]);
const JPEG = concat([0xff, 0xd8, 0xff, 0xe0], [1, 2, 3]);
const GIF = concat(text('GIF89a'), [1, 2, 3]);
const WEBP = concat(text('RIFF'), [1, 2, 3, 4], text('WEBP'), [1, 2, 3]);

describe('cloud chat pictures', () => {
  it('reads the real type from the bytes', () => {
    expect(sniffPicture(PNG)).toBe(PictureMime.Png);
    expect(sniffPicture(JPEG)).toBe(PictureMime.Jpeg);
    expect(sniffPicture(GIF)).toBe(PictureMime.Gif);
    expect(sniffPicture(WEBP)).toBe(PictureMime.Webp);
  });

  it('refuses SVG and unknown bytes whatever the declared type', () => {
    for (const bytes of [text('<svg xmlns="http://www.w3.org/2000/svg"></svg>'), text('<html></html>'), text('not a picture')]) {
      expect(readPicture(bytes)).toEqual({ ok: false, fault: PictureFault.Unsupported });
    }
  });

  it('accepts up to four megabytes and refuses more', () => {
    expect(readPicture(PNG)).toEqual({ ok: true, mime: PictureMime.Png });
    expect(readPicture(concat(PNG, new Uint8Array(MAX_PICTURE_BYTES)))).toEqual({ ok: false, fault: PictureFault.TooLarge });
  });
});
