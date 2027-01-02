import { expect, it } from 'vitest';
import { pictureSize } from './picture-size';

const bytes = (...parts: (string | number[])[]) => Uint8Array.from(parts.flatMap((part) => (typeof part === 'string' ? [...part].map((char) => char.charCodeAt(0)) : part)));
const size = { w: 300, h: 200 };

it('reads the size from the first bytes of a picture', () => {
  expect(pictureSize(bytes([0x89], 'PNG\r\n', [0x1a, 0x0a, 0, 0, 0, 13], 'IHDR', [0, 0, 1, 44, 0, 0, 0, 200]))).toEqual(size);
  expect(pictureSize(bytes('GIF89a', [44, 1, 200, 0]))).toEqual(size);
  expect(pictureSize(bytes([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc2, 0, 11, 8, 0, 200, 1, 44, 3, 0, 0, 0]))).toEqual(size);
  expect(pictureSize(bytes('RIFF', [0, 0, 0, 0], 'WEBPVP8X', [10, 0, 0, 0, 0, 0, 0, 0, 43, 1, 0, 199, 0, 0, 0, 0, 0, 0]))).toEqual(size);
});

it('says nothing for bytes it cannot read', () => {
  expect(pictureSize(bytes('<svg/>'))).toBeNull();
  expect(pictureSize(bytes([0xff, 0xd8, 0xff]))).toBeNull();
});
