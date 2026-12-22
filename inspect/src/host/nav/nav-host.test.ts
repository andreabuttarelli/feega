import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ToHost, ToView, type ViewMessage } from '../../messages';
import { navHost } from './nav-host';
import { EMPTY_NAV } from './nav-spec';

let root = '';

afterEach(() => rm(root, { recursive: true, force: true }));

async function rig() {
  root = await mkdtemp(join(tmpdir(), 'feega-nav-host-'));
  const posted: ViewMessage[] = [];
  const host = navHost({ root: () => root, post: (m) => void posted.push(m) });

  return { host, posted };
}

describe('navHost', () => {
  it('sends the manifest to the view', async () => {
    const { host, posted } = await rig();

    await host.handle({ kind: ToHost.Nav });

    expect(posted).toEqual([{ kind: ToView.NavState, nav: EMPTY_NAV, ignored: [] }]);
  });

  it('writes what the user dragged and sends the new manifest', async () => {
    const { host, posted } = await rig();

    await host.handle({ kind: ToHost.NavWrite, nav: { ...EMPTY_NAV, views: ['b', 'a'] } });

    expect(JSON.parse(await readFile(join(root, '.feega/nav.json'), 'utf8')).views).toEqual(['b', 'a']);
    expect(posted.at(-1)).toMatchObject({ kind: ToView.NavState, nav: { views: ['b', 'a'] } });
  });

  it('keeps the file and says why when the view sends something the schema refuses', async () => {
    const { host, posted } = await rig();

    await host.handle({ kind: ToHost.NavWrite, nav: { ...EMPTY_NAV, views: ['a', 'a'] } });

    expect(posted.at(-1)).toMatchObject({ kind: ToView.NavState, nav: EMPTY_NAV, problem: '"a" is listed twice' });
  });
});
