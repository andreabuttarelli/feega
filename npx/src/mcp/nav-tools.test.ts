import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NAV_INSTRUCTIONS, navTools } from './nav-tools';

let root = '';
let tools: ReturnType<typeof navTools>;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'feega-nav-tools-'));
  tools = navTools(async () => ({ root }), '/elsewhere');
});

afterEach(() => rm(root, { recursive: true, force: true }));

const saved = async () => JSON.parse(await readFile(join(root, '.feega/nav.json'), 'utf8'));

describe('navigation tools', () => {
  it('pins a view in the sidebar and unpins it', async () => {
    await tools.feega_nav_pin.run({ kind: 'view', id: 'launch', label: 'Launch', icon: 'chart' });

    expect((await saved()).pins).toEqual([{ target: { kind: 'view', id: 'launch' }, label: 'Launch', icon: 'chart' }]);

    await tools.feega_nav_unpin.run({ kind: 'view', id: 'launch' });

    expect((await saved()).pins).toEqual([]);
  });

  it('pins at a position', async () => {
    await tools.feega_nav_pin.run({ kind: 'view', id: 'a', label: 'A', icon: 'chart' });
    await tools.feega_nav_pin.run({ kind: 'table', id: 'posts', label: 'Posts', icon: 'table', position: 0 });

    expect((await saved()).pins.map((p: { label: string }) => p.label)).toEqual(['Posts', 'A']);
  });

  it('rejects an icon outside the fixed set with the list of icons', async () => {
    await expect(tools.feega_nav_pin.run({ kind: 'view', id: 'a', label: 'A', icon: 'rocket' })).rejects.toThrow(/icon must be one of chart/);
  });

  it('reorders views and pages and groups pages', async () => {
    await tools.feega_nav_reorder_views.run({ ids: ['b', 'a'] });
    await tools.feega_nav_reorder_pages.run({ routes: ['/pricing', '/'] });
    await tools.feega_nav_group_pages.run({ groups: [{ title: 'Marketing', routes: ['/pricing'] }] });

    expect(await tools.feega_nav_get.run({})).toMatchObject({ nav: { views: ['b', 'a'], pages: { order: ['/pricing', '/'], groups: [{ title: 'Marketing', routes: ['/pricing'] }] } }, ignored: [] });
  });

  it('rejects a bad change with the reason and keeps the file', async () => {
    await tools.feega_nav_reorder_views.run({ ids: ['a'] });

    await expect(tools.feega_nav_reorder_views.run({ ids: ['x', 'x'] })).rejects.toThrow('"x" is listed twice');
    await expect(tools.feega_nav_unpin.run({ kind: 'page', id: '/nope' })).rejects.toThrow('page "/nope" is not pinned');

    expect((await saved()).views).toEqual(['a']);
  });

  it('tells the agent the user stays in control and the icons are a fixed set', () => {
    expect(NAV_INSTRUCTIONS).toMatch(/user can unpin and reorder/i);
    expect(tools.feega_nav_pin.description).toContain(NAV_INSTRUCTIONS);
  });
});
