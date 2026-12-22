import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CACHE_BYTES, CACHE_LIMIT, flowsCache, type CachedSnap } from './flows-cache';

let dirs: string[] = [];
afterEach(async () => {
  await Promise.all(dirs.map((d) => rm(d, { recursive: true, force: true })));
  dirs = [];
});

const temp = async () => {
  const dir = await mkdtemp(join(tmpdir(), 'flows-cache-'));
  dirs.push(dir);

  return dir;
};

const entry = (key: string, extra: Partial<CachedSnap> = {}): CachedSnap => ({ key, target: `/${key}`, files: [], snap: { url: `data:image/png;base64,${key}`, height: 900, capped: false, target: `/${key}` }, ...extra });

async function setup() {
  const cache = await temp();
  const root = await temp();

  return { cache, root, store: flowsCache({ dir: cache, root }) };
}

describe('the picture cache of the Flows canvas', () => {
  it('gives back what was saved, in a later session', async () => {
    const { cache, root, store } = await setup();
    await store.save([entry('a'), entry('b', { snap: { url: 'data:image/png;base64,B', height: 5, capped: true, target: '/b', anchors: [], branches: [] } })]);

    const loaded = await flowsCache({ dir: cache, root }).load();

    expect(loaded.map((e) => e.key).sort()).toEqual(['a', 'b']);
    expect(loaded.find((e) => e.key === 'b')!.snap.capped).toBe(true);
  });

  it('drops pictures taken by an older renderer', async () => {
    const { cache, root } = await setup();
    await flowsCache({ dir: cache, root, renderer: 'old' }).save([entry('a')]);

    expect(await flowsCache({ dir: cache, root, renderer: 'new' }).load()).toEqual([]);
  });

  it('drops pictures taken on another commit', async () => {
    const { cache, root } = await setup();
    await flowsCache({ dir: cache, root, head: 'aaa' }).save([entry('a')]);

    expect(await flowsCache({ dir: cache, root, head: 'bbb' }).load()).toEqual([]);
  });

  it('keeps pictures taken on the same commit', async () => {
    const { cache, root } = await setup();
    await flowsCache({ dir: cache, root, head: 'aaa' }).save([entry('a')]);

    expect((await flowsCache({ dir: cache, root, head: 'aaa' }).load()).map((e) => e.key)).toEqual(['a']);
  });

  it('keeps pictures taken by the same renderer', async () => {
    const { cache, root } = await setup();
    await flowsCache({ dir: cache, root, renderer: 'same' }).save([entry('a')]);

    expect((await flowsCache({ dir: cache, root, renderer: 'same' }).load()).map((e) => e.key)).toEqual(['a']);
  });

  it('replaces the picture of the same page and path, never adds a second one', async () => {
    const { store } = await setup();
    await store.save([entry('a')]);
    await store.save([entry('a', { snap: { url: 'data:image/png;base64,NEW', height: 1, capped: false, target: '/a' } })]);

    const loaded = await store.load();

    expect(loaded).toHaveLength(1);
    expect(loaded[0].snap.url).toContain('NEW');
  });

  it('keeps one picture per concrete path of a dynamic page', async () => {
    const { store } = await setup();
    await store.save([entry('/blog/[slug]::desktop', { target: '/blog/one' }), entry('/blog/[slug]::desktop', { target: '/blog/two' })]);

    expect((await store.load()).map((e) => e.target).sort()).toEqual(['/blog/one', '/blog/two']);
  });

  it('drops every picture when a source file changed after they were taken, whatever page it belongs to', async () => {
    const { root, store } = await setup();
    await mkdir(join(root, 'src'), { recursive: true });
    const file = join(root, 'src', 'page.svelte');
    await writeFile(file, 'x');
    await store.save([entry('a', { files: ['src/page.svelte'] }), entry('b', { files: ['src/other.svelte'] })]);

    const later = new Date(Date.now() + 60_000);
    await utimes(file, later, later);

    expect(await store.load()).toEqual([]);
  });

  it('keeps pictures when only files that never render changed', async () => {
    const { root, store } = await setup();
    await mkdir(join(root, 'node_modules', 'pkg'), { recursive: true });
    await writeFile(join(root, 'node_modules', 'pkg', 'index.js'), 'x');
    await writeFile(join(root, 'notes.txt'), 'x');
    await store.save([entry('a')]);
    const later = new Date(Date.now() + 60_000);
    await utimes(join(root, 'node_modules', 'pkg', 'index.js'), later, later);
    await utimes(join(root, 'notes.txt'), later, later);

    expect((await store.load()).map((e) => e.key)).toEqual(['a']);
  });

  it('ignores a file written by another version or half written', async () => {
    const { cache, store } = await setup();
    await store.save([entry('a')]);
    const [project] = await readdir(cache);
    const folder = join(cache, project);
    await writeFile(join(folder, 'broken.json'), '{"v":');
    await writeFile(join(folder, 'future.json'), JSON.stringify({ v: 99, key: 'z', target: '/z', savedAt: 0, files: [], snap: {} }));

    expect((await store.load()).map((e) => e.key)).toEqual(['a']);
  });

  it('keeps projects apart', async () => {
    const cache = await temp();
    const one = flowsCache({ dir: cache, root: '/tmp/project-one' });
    const two = flowsCache({ dir: cache, root: '/tmp/project-two' });
    await one.save([entry('a')]);

    expect(await two.load()).toEqual([]);
  });

  it('forgets the oldest pictures past the limit', async () => {
    const { store } = await setup();
    const many = Array.from({ length: CACHE_LIMIT + 5 }, (_, i) => entry(`p${i}`));

    await store.save(many);

    expect(await store.load()).toHaveLength(CACHE_LIMIT);
  });

  it('loads an empty cache when the folder does not exist yet', async () => {
    const root = await temp();

    expect(await flowsCache({ dir: join(root, 'nothing-here'), root }).load()).toEqual([]);
  });

  it('keeps the folder under its size limit, dropping the oldest pictures first', async () => {
    const { cache, root, store } = await setup();
    const big = (key: string) => entry(key, { snap: { url: `data:image/png;base64,${'x'.repeat(Math.floor(CACHE_BYTES / 4))}`, height: 5, capped: false, target: `/${key}`, anchors: [], branches: [] } });
    await store.save([big('old')]);
    const folder = join(cache, (await readdir(cache))[0]);
    const [oldFile] = await readdir(folder);
    await utimes(join(folder, oldFile), new Date(1000), new Date(1000));

    await store.save([big('a'), big('b'), big('c'), big('d')]);

    const kept = (await store.load()).map((e) => e.key).sort();
    expect(kept).not.toContain('old');
    expect(kept.length).toBeLessThanOrEqual(3);
    expect(kept.length).toBeGreaterThan(0);
    void root;
  });

  describe('showing the pictures before the freshness check', () => {
    const source = async (root: string, name: string, at: number) => {
      await mkdir(join(root, 'src'), { recursive: true });
      await writeFile(join(root, name), 'x');
      await utimes(join(root, name), new Date(at), new Date(at));
    };

    it('gives the pictures at once and names the stale ones after', async () => {
      const { cache, root, store } = await setup();
      await source(root, 'src/a.svelte', 1000);
      await source(root, 'src/b.svelte', 1000);
      await store.save([entry('a', { files: ['src/a.svelte'] }), entry('b', { files: ['src/b.svelte'] })]);
      await source(root, 'src/a.svelte', Date.now() + 5000);

      const first = await flowsCache({ dir: cache, root }).loadFirst();

      expect(first.entries.map((e) => e.key).sort()).toEqual(['a', 'b']);
      expect(await first.stale()).toEqual(['a']);
    });

    it('marks every picture when the git head moved', async () => {
      const { cache, root, store } = await setup();
      await source(root, 'src/a.svelte', 1000);
      await store.save([entry('a', { files: ['src/a.svelte'] }), entry('b', { files: ['src/a.svelte'] })]);

      const first = await flowsCache({ dir: cache, root, head: 'moved' }).loadFirst();

      expect((await first.stale()).sort()).toEqual(['a', 'b']);
    });

    it('marks all pictures when a picture does not know its files and a source is newer', async () => {
      const { cache, root, store } = await setup();
      await store.save([entry('a', { files: [] })]);
      await source(root, 'src/c.svelte', Date.now() + 5000);

      const first = await flowsCache({ dir: cache, root }).loadFirst();

      expect(await first.stale()).toEqual(['a']);
    });

    it('keeps every picture and marks none when nothing changed', async () => {
      const { cache, root, store } = await setup();
      await source(root, 'src/a.svelte', 1000);
      await store.save([entry('a', { files: ['src/a.svelte'] })]);

      const first = await flowsCache({ dir: cache, root }).loadFirst();

      expect(await first.stale()).toEqual([]);
    });
  });
});

