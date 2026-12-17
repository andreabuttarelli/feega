import { mkdtemp, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PREVIEW_FORMAT, componentPreviews, diskPreviewStore, memoryPreviewStore } from './component-previews';

const PNG = 'iVBORw0KGgo=';
const MINUTE_MS = 60_000;

async function project() {
  const root = await mkdtemp(join(tmpdir(), 'previews-'));
  await writeFile(join(root, 'Card.jsx'), 'export default () => <i />');

  return root;
}

describe('componentPreviews', () => {
  it('returns the saved preview of a component file', async () => {
    const root = await project();
    const previews = componentPreviews({ root, store: memoryPreviewStore() });

    await previews.save('Card.jsx', PNG);

    expect(await previews.cached(['Card.jsx', 'Other.jsx'])).toEqual([{ file: 'Card.jsx', png: PNG }]);
  });

  it('drops the preview when the file changes', async () => {
    const root = await project();
    const previews = componentPreviews({ root, store: memoryPreviewStore() });
    await previews.save('Card.jsx', PNG);

    const later = new Date(Date.now() + MINUTE_MS);
    await utimes(join(root, 'Card.jsx'), later, later);

    expect(await previews.cached(['Card.jsx'])).toEqual([]);
  });

  it('keeps the preview on disk for the next session', async () => {
    const root = await project();
    await componentPreviews({ root, store: diskPreviewStore(root) }).save('Card.jsx', PNG);

    expect(await componentPreviews({ root, store: diskPreviewStore(root) }).cached(['Card.jsx'])).toEqual([{ file: 'Card.jsx', png: PNG }]);
  });

  it('ignores a preview saved by an older format', async () => {
    const root = await project();
    const store = memoryPreviewStore();
    await componentPreviews({ root, store, format: PREVIEW_FORMAT - 1 }).save('Card.jsx', PNG);

    expect(await componentPreviews({ root, store }).cached(['Card.jsx'])).toEqual([]);
  });

  it('ignores a file that does not exist', async () => {
    const root = await project();
    const previews = componentPreviews({ root, store: memoryPreviewStore() });

    await previews.save('Gone.jsx', PNG);

    expect(await previews.cached(['Gone.jsx'])).toEqual([]);
  });
});
