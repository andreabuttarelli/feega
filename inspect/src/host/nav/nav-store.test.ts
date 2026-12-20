import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pin, setViewOrder } from './nav-ops';
import { navStore } from './nav-store';
import { EMPTY_NAV, NavIcon, NavTargetKind } from './nav-spec';

let root = '';

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'feega-nav-'));
});

afterEach(() => rm(root, { recursive: true, force: true }));

const launch = { target: { kind: NavTargetKind.View, id: 'launch' }, label: 'Launch', icon: NavIcon.Chart };

describe('navStore', () => {
  it('reads an empty manifest when there is no file', async () => {
    expect(await navStore(root).read()).toEqual({ nav: EMPTY_NAV, ignored: [] });
  });

  it('writes the manifest the user or an agent changed, and reads it back', async () => {
    const store = navStore(root);

    expect(await store.change((nav) => pin(nav, launch))).toEqual({ ok: true });

    expect(JSON.parse(await readFile(join(root, '.feega/nav.json'), 'utf8')).pins).toHaveLength(1);
    expect((await store.read()).nav.pins[0].label).toBe('Launch');
  });

  it('refuses a change with the reason and leaves the file as it was', async () => {
    const store = navStore(root);
    await store.change((nav) => pin(nav, launch));

    expect(await store.change((nav) => setViewOrder(nav, ['a', 'a']))).toEqual({ ok: false, problem: '"a" is listed twice' });

    expect((await store.read()).nav.views).toEqual([]);
  });

  it('keeps what is valid in a hand-edited file and reports the rest', async () => {
    await mkdir(join(root, '.feega'), { recursive: true });
    await writeFile(join(root, '.feega/nav.json'), JSON.stringify({ pins: [{ ...launch, icon: 'rocket' }], views: ['b', 'a'] }));

    const { nav, ignored } = await navStore(root).read();

    expect(nav.views).toEqual(['b', 'a']);
    expect(ignored).toHaveLength(1);
  });

  it('writes a whole manifest from the editor after checking it', async () => {
    const store = navStore(root);

    expect(await store.replace({ ...EMPTY_NAV, views: ['b', 'a'] })).toEqual({ ok: true });
    expect(await store.replace({ ...EMPTY_NAV, views: ['a', 'a'] })).toEqual({ ok: false, problem: '"a" is listed twice' });
    expect((await store.read()).nav.views).toEqual(['b', 'a']);
  });
});
