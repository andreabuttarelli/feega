import { describe, expect, it } from 'vitest';
import { ACCEPT, bytesOf, cameraShown, imageRowView, mimeOfName, removePicture, unseenImages } from './ai-images';
import { ItemKind, type Item } from '../host/ai/transcript';

const png = (data = 'iVBORw0K') => ({ mimeType: 'image/png', data });

describe('images on the composer', () => {
  it('removes the picture at a position', () => {
    expect(removePicture([png('a'), png('b'), png('c')], 1).map((p) => p.data)).toEqual(['a', 'c']);
  });

  it('measures the bytes of a base64 string', () => {
    expect(bytesOf('QUJD')).toBe(3);
    expect(bytesOf('QUI=')).toBe(2);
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

  it('asks for the images a tool returned', () => {
    const tool: Item = { kind: ItemKind.Tool, tool: { id: 't', title: 'Shot', kind: 'other', status: 'done' as never, diffs: [], images: [ref('t1')] } };

    expect(unseenImages([tool], {}, new Set())).toEqual([ref('t1')]);
  });

  it('asks once for an image shared by two messages', () => {
    expect(unseenImages([user('a'), user('a')], {}, new Set())).toEqual([ref('a')]);
  });
});
