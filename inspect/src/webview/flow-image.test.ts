import { afterEach, expect, it, vi } from 'vitest';
import { decodePng } from './flow-image';

const PNG_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_URL = 'data:image/png;base64,iVBORw0KGgo=';

afterEach(() => vi.unstubAllGlobals());

it('decodes a png data url into a bitmap without fetch', async () => {
  const blobs: Blob[] = [];
  vi.stubGlobal('fetch', () => {
    throw new Error('fetch is blocked by the content security policy');
  });
  vi.stubGlobal('createImageBitmap', async (blob: Blob) => {
    blobs.push(blob);

    return { width: 1, height: 1 };
  });

  await decodePng(PNG_URL);

  expect(blobs).toHaveLength(1);
  expect(blobs[0].type).toBe('image/png');
  expect([...new Uint8Array(await blobs[0].arrayBuffer())]).toEqual(PNG_BYTES);
});
