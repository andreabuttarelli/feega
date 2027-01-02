import { describe, expect, it } from 'vitest';
import { createFakeStore } from './fake-store';
import { PICTURE_TTL_MS } from './picture';
import { purgePictures } from './picture-cleanup';

const NOW = Date.parse('2027-01-02T12:00:00.000Z');
const OLD = new Date(NOW - PICTURE_TTL_MS - 60_000).toISOString();
const RECENT = new Date(NOW - PICTURE_TTL_MS + 60_000).toISOString();

describe('unused picture cleanup', () => {
  it('removes only pictures older than a day that were never used, and does nothing without the key', async () => {
    const fake = createFakeStore();
    const add = (id: string, createdAt: string, chatId: string | null = null) =>
      fake.pictureStore.insert({ id, orgId: 'org', projectId: 'project', authorId: 'ada', mimeType: 'image/png' as never, sealed: 'v1.abc', nowIso: createdAt });
    await add('old-unused', OLD);
    await add('old-used', OLD);
    await fake.pictureStore.attach(['old-used'], { chatId: 'chat', mid: 'm1', projectId: 'project', authorId: 'ada', nowIso: OLD });
    await add('recent', RECENT);

    expect(await purgePictures({ key: () => undefined, pictures: () => fake.pictureStore }, NOW)).toBe(0);
    expect(await purgePictures({ key: () => 'key', pictures: () => fake.pictureStore }, NOW)).toBe(1);
    expect([...fake.pictures.keys()].sort()).toEqual(['old-used', 'recent']);
  });
});
