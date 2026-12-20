import { mkdir, mkdtemp, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ToHost, ToView, type ViewMessage } from '../../messages';
import { ResultKind } from './dashboard-run';
import { dataHost } from './data-host';
import { memoryFnGate } from './fn-gate';
import { parseDashboard } from './dashboard-spec';

const POST = '---\ntitle: Hello\ncustom: keep\n---\n\nBody stays.\n';

const view = {
  title: 'Posts',
  blocks: [{ kind: 'table', title: 'Posts', source: { kind: 'markdown', glob: 'content/posts/*.md' }, writable: { columns: ['title'], ops: ['update', 'create', 'remove'] } }]
};

async function rig(max?: number) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'md-host-')));
  await mkdir(join(root, '.feega/views'), { recursive: true });
  await mkdir(join(root, 'content/posts'), { recursive: true });
  await writeFile(join(root, '.feega/views/posts.json'), JSON.stringify(view));
  await writeFile(join(root, 'content/posts/hello.md'), POST);
  const posted: ViewMessage[] = [];
  const host = dataHost({ root: () => root, fence: () => root, appUrl: () => null, post: (m) => void posted.push(m), pg: { run: vi.fn() } as never, http: vi.fn() as never, writes: async () => 'auto' as never, collections: async () => [], fns: { gate: memoryFnGate(), runner: vi.fn() }, maxWrites: max });
  const of = (kind: ToView) => posted.filter((m) => m.kind === kind) as unknown as Record<string, any>[];
  const send = (m: object) => host.handle(m as never);
  const log = async () => (await readFile(join(root, '.feega/views/posts.log.jsonl'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
  const result = async () => {
    await send({ kind: ToHost.DashboardRun, id: 'posts' });

    return of(ToView.DashboardResult).at(-1)!.result;
  };

  return { root, send, of, log, result, post: () => readFile(join(root, 'content/posts/hello.md'), 'utf8') };
}

const edit = { kind: ToHost.TableEdit as const, id: 'posts', block: 0, op: 'update', row: 0, changes: { title: 'Renamed' } };

describe('a table of markdown files', () => {
  it('is a spec the store accepts, keyed by the slug without saying so', () => {
    const out = parseDashboard(JSON.stringify(view));

    expect(out.ok && out.dashboard.blocks[0]).toMatchObject({ writable: { key: ['slug'], columns: ['title'] } });
  });

  it('refuses a glob that leaves the project or a writable table with a bad column', () => {
    const bad = (source: object, writable: object = view.blocks[0].writable) => parseDashboard(JSON.stringify({ title: 'x', blocks: [{ kind: 'table', source, writable }] }));

    expect(bad({ kind: 'markdown', glob: '../x/*.md' }).ok).toBe(false);
    expect(bad({ kind: 'markdown', glob: 'content/**/*.md' }).ok).toBe(false);
    expect(bad({ kind: 'markdown', glob: 'content/posts/*.md' }, { columns: ['slug'], ops: ['update'] }).ok).toBe(false);
  });

  it('draws the files as rows', async () => {
    const { result } = await rig();
    const shown = await result();

    expect(shown.blocks[0]).toMatchObject({ kind: ResultKind.Table, rows: [{ slug: 'hello', title: 'Hello', custom: 'keep' }], writable: { key: ['slug'] } });
  });

  it('edits a cell only after a preview, the owner turning changes on and a confirmation, then logs it', async () => {
    const { send, of, post, log, result } = await rig();
    await result();
    await send(edit);

    const preview = of(ToView.ActionPreview)[0];
    expect(preview).toMatchObject({ target: expect.stringContaining('update()'), payload: [{ slug: 'hello' }, { title: 'Renamed' }], enabled: false });
    expect(await post()).toBe(POST);

    await send({ kind: ToHost.ActionConfirm, token: preview.token });
    expect(await post()).toBe(POST);

    await send({ kind: ToHost.ActionEnable, id: 'posts' });
    await send({ kind: ToHost.ActionConfirm, token: preview.token });

    expect(await post()).toBe('---\ntitle: Renamed\ncustom: keep\n---\n\nBody stays.\n');
    expect(await log()).toEqual([expect.objectContaining({ actor: 'owner', ok: true, target: expect.stringContaining('update()'), input: expect.stringMatching(/^[0-9a-f]{16}$/) })]);
  });

  it('adds and deletes rows through the same confirmation', async () => {
    const { send, of, root } = await rig();
    await send({ kind: ToHost.DashboardRun, id: 'posts' });
    await send({ kind: ToHost.ActionEnable, id: 'posts' });
    await send({ kind: ToHost.TableEdit, id: 'posts', block: 0, op: 'create', changes: { title: 'Brand new' } });
    await send({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview).at(-1)!.token });
    await send({ kind: ToHost.TableEdit, id: 'posts', block: 0, op: 'remove', row: 1 });
    await send({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview).at(-1)!.token });

    expect((await readdir(join(root, 'content/posts'))).sort()).toEqual(['.removed', 'brand-new.md']);
  });

  it('refuses the 31st change in a minute, like every other action', async () => {
    const { send, of, result } = await rig(1);
    await result();
    await send({ kind: ToHost.ActionEnable, id: 'posts' });
    for (const title of ['One', 'Two']) {
      await send({ ...edit, changes: { title } });
      await send({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview).at(-1)!.token });
    }

    expect(of(ToView.ActionDone).at(-1)).toMatchObject({ ok: false, message: expect.stringMatching(/Too many changes/) });
  });

  it('never lets a teammate turn changes on', async () => {
    const { send, of } = await rig();
    await send({ kind: ToHost.ActionEnable, id: 'posts', by: { userId: 'u2', name: 'Bo' } } as never);

    expect(of(ToView.ActionDone).at(-1)).toMatchObject({ ok: false });
  });
});
