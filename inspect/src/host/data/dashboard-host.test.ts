import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ToHost, ToView, type HostMessage, type ViewMessage } from '../../messages';
import { Decision } from '../content/publish-policy';
import { dataHost } from './data-host';
import { ResultKind } from './dashboard-run';
import { viewRuns } from './view-runs';
import type { PgPort } from './pg-port';
import type { HttpPort } from './source-http';

const VIEWS = '.feega/views';

async function project(files: Record<string, unknown>) {
  const root = await mkdtemp(join(tmpdir(), 'dash-host-'));
  for (const [name, body] of Object.entries(files)) {
    await mkdir(join(root, name, '..'), { recursive: true });
    await writeFile(join(root, name), typeof body === 'string' ? body : JSON.stringify(body));
  }

  return root;
}

function rig(root: string) {
  const posted: ViewMessage[] = [];
  const pg: PgPort = { run: async () => ({ rows: [], count: 0 }) };
  const http: HttpPort = async () => ({ status: 200, text: '[]' });
  const host = dataHost({ root: () => root, fence: () => root, appUrl: () => null, post: (m) => void posted.push(m), pg, http, writes: async () => Decision.Auto, collections: async () => [{ id: 'posts', dir: 'content/posts' }] });
  const send = (m: HostMessage) => host.handle(m as never);

  return { send, posted };
}

const dashboard = {
  title: 'Blog',
  blocks: [
    { kind: 'metric', title: 'Posts', source: { kind: 'collection', id: 'posts' }, agg: 'count' },
    { kind: 'table', source: { kind: 'file', path: 'data/visits.csv', format: 'csv' } },
    { kind: 'markdown', text: 'Notes' }
  ]
};

const files = {
  [`${VIEWS}/blog.json`]: dashboard,
  [`${VIEWS}/signups.json`]: { title: 'Signups', source: { kind: 'files', path: 'a.json', format: 'json' }, show: { shape: 'table' } },
  'content/posts/one.md': '---\ntitle: One\n---\nBody',
  'content/posts/two.md': '---\ntitle: Two\n---\nBody',
  'data/visits.csv': 'day,visits\nmon,3\ntue,5\n'
};

const last = <K extends ToView>(posted: ViewMessage[], kind: K) => posted.filter((m) => m.kind === kind).at(-1) as Extract<ViewMessage, { kind: K }>;

describe('dataHost dashboards', () => {
  it('lists the dashboards apart from the older views', async () => {
    const { send, posted } = rig(await project(files));

    await send({ kind: ToHost.Dashboards });

    expect(last(posted, ToView.DashboardList).dashboards).toEqual([{ id: 'blog', title: 'Blog', description: '', blocks: 3 }]);
  });

  it('does not list a dashboard among the older views', async () => {
    const { send, posted } = rig(await project(files));

    await send({ kind: ToHost.Data });

    expect(last(posted, ToView.DataList).views.map((v) => v.id)).toEqual(['signups']);
  });

  it('runs a dashboard reading a collection through its folder and a csv file', async () => {
    const { send, posted } = rig(await project(files));

    await send({ kind: ToHost.DashboardRun, id: 'blog' });

    const { result } = last(posted, ToView.DashboardResult);
    expect(result.blocks[0]).toMatchObject({ kind: ResultKind.Metric, value: 2 });
    expect(result.blocks[1]).toMatchObject({ kind: ResultKind.Table, rows: [{ day: 'mon', visits: 3 }, { day: 'tue', visits: 5 }] });
    expect(result.blocks[2]).toMatchObject({ kind: ResultKind.Markdown, text: 'Notes' });
  });

  it('shows a block error when the collection is not in the project', async () => {
    const root = await project({ [`${VIEWS}/x.json`]: { title: 'X', blocks: [{ kind: 'table', source: { kind: 'collection', id: 'ghosts' } }] } });
    const { send, posted } = rig(root);

    await send({ kind: ToHost.DashboardRun, id: 'x' });

    expect(last(posted, ToView.DashboardResult).result.blocks[0]).toMatchObject({ kind: ResultKind.Error, problem: 'No collection named "ghosts"' });
  });

  it('answers an unknown dashboard with a problem, not a crash', async () => {
    const { send, posted } = rig(await project(files));

    await send({ kind: ToHost.DashboardRun, id: 'gone' });

    expect(last(posted, ToView.DashboardResult).result).toMatchObject({ id: 'gone', blocks: [{ kind: ResultKind.Error, problem: 'No view named "gone"' }] });
  });

  it('keeps the rows and time of a run where the data agent reads them', async () => {
    const root = await project(files);
    const { send } = rig(root);

    await send({ kind: ToHost.DashboardRun, id: 'blog' });

    expect((await viewRuns(root).read()).blog).toMatchObject({ rows: 4 });
  });
});
