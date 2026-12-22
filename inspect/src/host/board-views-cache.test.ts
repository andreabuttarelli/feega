import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { boardViewsCache } from './board-views-cache';

const rig = async () => ({ dir: await mkdtemp(join(tmpdir(), 'bvc-')), root: '/projects/site' });

describe('the saved picture and tree of each app view', () => {
  it('a new cache over the same folder, as after a restart, gives them back', async () => {
    const where = await rig();
    await boardViewsCache(where).save({ board: 'b', id: 'view-1', content: 'A', image: 'data:image/png;base64,AAA' });
    await boardViewsCache(where).save({ board: 'b', id: 'view-1', content: 'A', tree: [] });

    const back = await boardViewsCache(where).load('b');

    expect(back).toHaveLength(1);
    expect(back[0]).toMatchObject({ id: 'view-1', content: 'A', image: 'data:image/png;base64,AAA', tree: [] });
  });

  it('forgets the old picture when the saved state of the view changed', async () => {
    const where = await rig();
    await boardViewsCache(where).save({ board: 'b', id: 'view-1', content: 'A', image: 'old' });
    await boardViewsCache(where).save({ board: 'b', id: 'view-1', content: 'B', tree: [] });

    const [one] = await boardViewsCache(where).load('b');

    expect(one.image).toBeUndefined();
    expect(one.content).toBe('B');
  });

  it('keeps boards and projects apart', async () => {
    const where = await rig();
    await boardViewsCache(where).save({ board: 'b', id: 'view-1', content: 'A' });
    await boardViewsCache(where).save({ board: 'c', id: 'view-2', content: 'A' });

    expect((await boardViewsCache(where).load('b')).map((one) => one.id)).toEqual(['view-1']);
    expect(await boardViewsCache({ ...where, root: '/other' }).load('b')).toEqual([]);
  });
});
