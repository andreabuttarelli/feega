import { describe, expect, it } from 'vitest';
import { MAX_PICTURES, MAX_PICTURE_BYTES, vettedPictures } from './phone-pictures';

const base64 = (bytes: number[], padTo = 0): string => Buffer.from([...bytes, ...new Array(padTo).fill(0)]).toString('base64');

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const GIF = [...Buffer.from('GIF89a')];
const WEBP = [...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WEBP')];

const picture = (mimeType: string, bytes: number[], padTo = 0) => ({ mimeType, data: base64(bytes, padTo) });

describe('pictures from a phone', () => {
  it.each([
    ['image/png', PNG],
    ['image/jpeg', JPEG],
    ['image/gif', GIF],
    ['image/webp', WEBP]
  ])('keeps a real %s', (mimeType, bytes) => {
    expect(vettedPictures([picture(mimeType, bytes)])).toEqual([picture(mimeType, bytes)]);
  });

  it('takes no pictures as an empty list', () => {
    expect(vettedPictures([])).toEqual([]);
    expect(vettedPictures(undefined)).toEqual([]);
  });

  it(`allows ${MAX_PICTURES} pictures and not one more`, () => {
    const many = (count: number) => Array.from({ length: count }, () => picture('image/png', PNG));

    expect(vettedPictures(many(MAX_PICTURES))).toHaveLength(MAX_PICTURES);
    expect(vettedPictures(many(MAX_PICTURES + 1))).toBeNull();
  });

  it('refuses a picture over the size limit', () => {
    expect(vettedPictures([picture('image/png', PNG, MAX_PICTURE_BYTES)])).toBeNull();
    expect(vettedPictures([picture('image/png', PNG, MAX_PICTURE_BYTES - PNG.length)])).not.toBeNull();
  });

  it('refuses bytes that are not the declared image', () => {
    expect(vettedPictures([picture('image/png', JPEG)])).toBeNull();
    expect(vettedPictures([picture('image/jpeg', [...Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')])])).toBeNull();
    expect(vettedPictures([picture('image/webp', [...Buffer.from('RIFF'), 0, 0, 0, 0, ...Buffer.from('WAVE')])])).toBeNull();
  });

  it('refuses SVG and types that are not pictures the agents read', () => {
    expect(vettedPictures([picture('image/svg+xml', [...Buffer.from('<svg/>')])])).toBeNull();
    expect(vettedPictures([picture('image/heic', JPEG)])).toBeNull();
    expect(vettedPictures([picture('application/pdf', PNG)])).toBeNull();
  });

  it('refuses data that is not base64', () => {
    expect(vettedPictures([{ mimeType: 'image/png', data: 'not base64!!' }])).toBeNull();
    expect(vettedPictures([{ mimeType: 'image/png', data: '' }])).toBeNull();
    expect(vettedPictures([{ mimeType: 'image/png', data: 5 }])).toBeNull();
  });

  it.each(['path', 'url', 'uri', 'file'])('refuses a picture that names a %s', (field) => {
    expect(vettedPictures([{ ...picture('image/png', PNG), [field]: '/etc/passwd' }])).toBeNull();
  });

  it('refuses anything that is not a list of pictures', () => {
    expect(vettedPictures('x')).toBeNull();
    expect(vettedPictures({ length: 1 })).toBeNull();
    expect(vettedPictures([null])).toBeNull();
    expect(vettedPictures(['image/png'])).toBeNull();
  });
});
