import { describe, expect, it } from 'vitest';
import { ACCEPT, MAX_IMAGES, MAX_IMAGE_BYTES, Refusal, REFUSALS, addPictures, cameraShown, imageRowView, mimeOfName, removePicture, unseenImages } from './ai-images';
import { ItemKind, type Item } from '../host/ai/transcript';

const png = (data = 'iVBORw0K') => ({ mimeType: 'image/png', data });
const bigBase64 = (bytes: number) => 'A'.repeat(Math.ceil((bytes * 4) / 3));

describe('images on the composer', () => {
  it('adds pictures to the ones already attached', () => {
    const out = addPictures([png('a')], [png('b'), png('c')], true);

    expect(out.pictures.map((p) => p.data)).toEqual(['a', 'b', 'c']);
    expect(out.refusal).toBeNull();
  });

  it('removes the picture at a position', () => {
    expect(removePicture([png('a'), png('b'), png('c')], 1).map((p) => p.data)).toEqual(['a', 'c']);
  });

  it('stops at the limit and says why', () => {
    const full = Array.from({ length: MAX_IMAGES }, (_, i) => png(String(i)));

    const out = addPictures(full, [png('extra')], true);

    expect(out.pictures).toEqual(full);
    expect(out.refusal).toBe(Refusal.TooMany);
  });

  it('keeps what fits when a batch overflows', () => {
    const four = Array.from({ length: MAX_IMAGES - 1 }, (_, i) => png(String(i)));

    const out = addPictures(four, [png('x'), png('y')], true);

    expect(out.pictures).toHaveLength(MAX_IMAGES);
    expect(out.refusal).toBe(Refusal.TooMany);
  });

  it('refuses a picture over the size limit', () => {
    const out = addPictures([], [{ mimeType: 'image/png', data: bigBase64(MAX_IMAGE_BYTES + 1024) }], true);

    expect(out.pictures).toEqual([]);
    expect(out.refusal).toBe(Refusal.TooBig);
  });

  it('accepts a picture just under the size limit', () => {
    const out = addPictures([], [{ mimeType: 'image/png', data: bigBase64(MAX_IMAGE_BYTES - 1024) }], true);

    expect(out.pictures).toHaveLength(1);
  });

  it('refuses anything that is not png, jpg, webp or gif', () => {
    const out = addPictures([], [{ mimeType: 'image/svg+xml', data: 'a' }, { mimeType: 'application/pdf', data: 'a' }], true);

    expect(out.pictures).toEqual([]);
    expect(out.refusal).toBe(Refusal.NotImage);
  });

  it.each(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])('accepts %s', (mimeType) => {
    expect(addPictures([], [{ mimeType, data: 'a' }], true).pictures).toHaveLength(1);
  });

  it('refuses every picture for an agent that cannot read images', () => {
    const out = addPictures([], [png()], false);

    expect(out.pictures).toEqual([]);
    expect(out.refusal).toBe(Refusal.NoSupport);
    expect(REFUSALS[Refusal.NoSupport]).toBe("This agent can't read images");
  });

  it('names the limits in the messages', () => {
    expect(REFUSALS[Refusal.TooMany]).toContain(String(MAX_IMAGES));
    expect(REFUSALS[Refusal.TooBig]).toContain('5 MB');
  });

  it('reads the type from a file name', () => {
    expect(mimeOfName('photo.JPG')).toBe('image/jpeg');
    expect(mimeOfName('a.webp')).toBe('image/webp');
    expect(mimeOfName('notes.txt')).toBe('');
  });

  it('offers the four types to the file picker', () => {
    expect(ACCEPT).toBe('image/png,image/jpeg,image/webp,image/gif');
  });
});

describe('the camera and image rows', () => {
  it('shows the camera only for an agent that takes images, once it is ready', () => {
    expect(cameraShown(true, true)).toBe(true);
    expect(cameraShown(false, true)).toBe(false);
    expect(cameraShown(true, false)).toBe(false);
  });

  it('enables Add image for an agent that takes images', () => {
    expect(imageRowView(true)).toEqual({ disabled: false, hint: null });
  });

  it('disables Add image with a hint when the agent cannot read images', () => {
    expect(imageRowView(false)).toEqual({ disabled: true, hint: "This agent can't read images" });
  });
});

describe('the thumbnails of past messages', () => {
  const ref = (hash: string) => ({ hash, mimeType: 'image/png' });
  const user = (...hashes: string[]): Item => ({ kind: ItemKind.User, text: 'see', context: null, images: hashes.map(ref) });

  it('asks for the images of the messages that are not loaded yet', () => {
    expect(unseenImages([user('a', 'b'), { kind: ItemKind.Agent, text: 'ok' }, user('c')], { a: png() }, new Set())).toEqual([ref('b'), ref('c')]);
  });

  it('does not ask twice for the same image', () => {
    expect(unseenImages([user('a')], {}, new Set(['a']))).toEqual([]);
  });

  it('asks once for an image shared by two messages', () => {
    expect(unseenImages([user('a'), user('a')], {}, new Set())).toEqual([ref('a')]);
  });
});
