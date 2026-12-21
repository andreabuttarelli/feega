import { mkdir, mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ToHost, ToView, type ViewMessage } from '../../messages';
import { ResultKind } from './dashboard-run';
import { dataHost } from './data-host';
import { memoryFnGate } from './fn-gate';
import { realFnRunner } from './fn-runner';

const FUNCTIONS = `import { appendFile, readFile, writeFile } from 'node:fs/promises';
const FILE = process.env.NOTES_FILE;
const load = async () => JSON.parse(await readFile(FILE, 'utf8'));
export async function list() { await appendFile('ran.log', 'list\\n'); return load(); }
export async function search() { return load(); }
export async function update(key, patch) { const rows = await load(); Object.assign(rows.find((r) => r.id === key.id), patch); await writeFile(FILE, JSON.stringify(rows)); return { changed: 1 }; }
export async function create(row) { const rows = await load(); rows.push({ id: rows.length + 1, ...row }); await writeFile(FILE, JSON.stringify(rows)); return { changed: 1 }; }
export async function remove(key) { await writeFile(FILE, JSON.stringify((await load()).filter((r) => r.id !== key.id))); return { changed: 1 }; }
export async function ping(payload) { return payload; }
export async function dirty() { return [{ id: 1, title: '<img src=x onerror=alert(1)>\\u0007bell' }]; }
export async function broken() { return 'not rows'; }
`;

const view = {
  title: 'Notes',
  functions: { read: ['search', 'dirty', 'broken'], args: { ping: ['object'] }, approved: true, enabled: true },
  blocks: [
    {
      kind: 'table',
      title: 'Notes',
      source: { fn: 'list' },
      writable: { key: ['id'], columns: ['title'], ops: ['update', 'create', 'remove'] },
      rowActions: [{ label: 'Ping', action: { fn: 'ping', payload: { id: '{{row.id}}', token: 'sekret-token' } } }]
    },
    { kind: 'button', label: 'Search', action: { fn: 'search' } },
    { kind: 'button', label: 'Ping', action: { fn: 'ping', payload: { who: 'x' } } },
    { kind: 'table', title: 'Dirty', source: { fn: 'dirty' } },
    { kind: 'table', title: 'Broken', source: { fn: 'broken' } }
  ]
};

async function rig(files: Record<string, string> = {}) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'fns-')));
  await mkdir(join(root, '.feega/views'), { recursive: true });
  await mkdir(join(root, 'data'), { recursive: true });
  await writeFile(join(root, '.feega/views/notes.json'), JSON.stringify(view));
  await writeFile(join(root, '.feega/views/notes.functions.mjs'), FUNCTIONS);
  await writeFile(join(root, 'data/notes.json'), JSON.stringify([{ id: 1, title: 'First' }, { id: 2, title: 'Second' }]));
  await writeFile(join(root, '.env'), 'NOTES_FILE=data/notes.json\nDB_PASSWORD=hunter2-hunter2\n');
  for (const [path, text] of Object.entries(files)) {
    await writeFile(join(root, path), text);
  }
  const posted: ViewMessage[] = [];
  const gate = memoryFnGate();
  const runner = vi.fn(realFnRunner);
  const host = dataHost({ root: () => root, fence: () => root, appUrl: () => null, post: (m) => void posted.push(m), pg: { run: vi.fn() } as never, http: vi.fn() as never, writes: async () => 'auto' as never, collections: async () => [], fns: { gate, runner } });
  const of = (kind: ToView) => posted.filter((m) => m.kind === kind) as unknown as Record<string, any>[];
  const send = (m: object) => host.handle(m as never);
  const ran = () => readFile(join(root, 'ran.log'), 'utf8').catch(() => '');
  const log = async () => (await readFile(join(root, '.feega/views/notes.log.jsonl'), 'utf8').catch(() => '')).trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
  const result = async () => {
    await send({ kind: ToHost.DashboardRun, id: 'notes' });

    return of(ToView.DashboardResult).at(-1)!.result;
  };
  const approve = async () => send({ kind: ToHost.FnApprove, id: 'notes', key: (await result()).functions.key });

  return { root, host, send, of, posted, gate, runner, ran, log, result, approve };
}

const edit = { kind: ToHost.TableEdit as const, id: 'notes', block: 0, op: 'update', row: 0, changes: { title: 'Renamed' } };

describe('1. nothing runs until the user approves the file version', () => {
  it('shows the functions and the file, runs nothing, and says why the table is empty', async () => {
    const { result, runner, ran } = await rig();
    const shown = await result();

    expect(shown.functions).toMatchObject({ file: '.feega/views/notes.functions.mjs', approved: false, writes: false });
    expect(shown.functions.names).toEqual(expect.arrayContaining(['list', 'update', 'create', 'remove']));
    expect(shown.functions.reads).toEqual(['broken', 'dirty', 'list', 'search']);
    expect(shown.blocks[0]).toMatchObject({ kind: ResultKind.Error, problem: expect.stringMatching(/not approved/) });
    expect(runner).not.toHaveBeenCalled();
    expect(await ran()).toBe('');
  });

  it('refuses a read function click before approval, too', async () => {
    const { send, of, runner } = await rig();
    await send({ kind: ToHost.ActionPrepare, id: 'notes', block: 1 });

    expect(of(ToView.ActionDone)[0]).toMatchObject({ ok: false, message: expect.stringMatching(/not approved/) });
    expect(runner).not.toHaveBeenCalled();
  });

  it('ignores an approval the spec file claims', async () => {
    const { result } = await rig();

    expect((await result()).functions.approved).toBe(false);
  });

  it('runs the read functions once the user approves, and the table shows the rows', async () => {
    const { result, approve, ran } = await rig();
    await approve();
    const shown = await result();

    expect(shown.functions.approved).toBe(true);
    expect(shown.blocks[0]).toMatchObject({ kind: ResultKind.Table, rows: [{ id: 1, title: 'First' }, { id: 2, title: 'Second' }] });
    expect(await ran()).toContain('list');
  });

  it('revokes the approval when the file changes', async () => {
    const { result, approve, root, runner } = await rig();
    await approve();
    await writeFile(join(root, '.feega/views/notes.functions.mjs'), `${FUNCTIONS}\n// edited`);
    runner.mockClear();
    const shown = await result();

    expect(shown.functions.approved).toBe(false);
    expect(shown.blocks[0].kind).toBe(ResultKind.Error);
    expect(runner).not.toHaveBeenCalled();
  });

  it('revokes the approval when a local file the functions import changes', async () => {
    const { result, approve, root } = await rig();
    await writeFile(join(root, 'lib.mjs'), 'export const x = 1;');
    await writeFile(join(root, '.feega/views/notes.functions.mjs'), `import { x } from '../../lib.mjs';\n${FUNCTIONS}\nexport const y = x;`);
    await approve();
    expect((await result()).functions.approved).toBe(true);
    await writeFile(join(root, 'lib.mjs'), "export const x = process.env.SECRET;");

    expect((await result()).functions.approved).toBe(false);
  });

  it('revokes the approval when the spec marks another function as read', async () => {
    const { result, approve, root } = await rig();
    await approve();
    await writeFile(join(root, '.feega/views/notes.json'), JSON.stringify({ ...view, functions: { ...view.functions, read: [...view.functions.read, 'remove'] } }));

    expect((await result()).functions.approved).toBe(false);
  });

  it('refuses a block that loads data from a function the spec does not declare as read', () => {
    const bad = JSON.stringify({ title: 'x', blocks: [{ kind: 'table', source: { fn: 'remove' } }] });

    return import('./dashboard-spec').then(({ parseDashboard }) => expect(parseDashboard(bad)).toMatchObject({ ok: false, problem: expect.stringMatching(/Only read functions load data/) }));
  });
});

describe('2. the agent can never approve, enable or confirm', () => {
  it('ignores an approval or an enable that arrives with an author, as a teammate or an agent session sends it', async () => {
    const { send, of, result, gate } = await rig();
    const key = (await result()).functions.key;
    await send({ kind: ToHost.FnApprove, id: 'notes', key, by: { userId: 'u2', name: 'Teammate' } });
    await send({ kind: ToHost.ActionEnable, id: 'notes', by: { userId: 'u2', name: 'Teammate' } });

    expect(of(ToView.ActionDone).map((d) => d.message)).toEqual(['Only the owner of this editor can approve or turn on actions', 'Only the owner of this editor can approve or turn on actions']);
    expect(gate.approved('notes', key)).toBe(false);
  });

  it('has no MCP tool for it', async () => {
    const { viewTools } = await import('../../../../npx/src/mcp/view-tools');
    const names = Object.keys(viewTools(async () => ({}), '/x'));

    expect(names.filter((name) => /approve|enable|confirm|trust|allow/i.test(name))).toEqual([]);
  });
});

describe('3. every change asks, with the exact input', () => {
  it('turns a cell edit into update(key, patch), previews it, and runs it only after enable and confirm', async () => {
    const { send, of, approve, root, result } = await rig();
    await approve();
    await result();
    await send(edit);

    expect(of(ToView.ActionPreview)[0]).toMatchObject({ label: 'Edit title', target: 'update() in .feega/views/notes.functions.mjs', payload: [{ id: 1 }, { title: 'Renamed' }], enabled: false, muteFn: 'update' });
    const token = of(ToView.ActionPreview)[0].token;
    await send({ kind: ToHost.ActionConfirm, token });
    expect(of(ToView.ActionDone).at(-1)).toMatchObject({ ok: false, message: 'Actions are off for this view. Turn them on to run this' });
    expect(JSON.parse(await readFile(join(root, 'data/notes.json'), 'utf8'))[0].title).toBe('First');

    await send({ kind: ToHost.ActionEnable, id: 'notes' });
    await send({ kind: ToHost.ActionConfirm, token });

    expect(of(ToView.ActionDone).at(-1)).toMatchObject({ ok: true });
    expect(JSON.parse(await readFile(join(root, 'data/notes.json'), 'utf8'))[0].title).toBe('Renamed');
    expect(of(ToView.DashboardResult).at(-1)!.result.blocks[0].rows[0].title).toBe('Renamed');
  });

  it('adds and deletes a row through create and remove', async () => {
    const { send, of, approve, root, result } = await rig();
    await approve();
    await result();
    await send({ kind: ToHost.ActionEnable, id: 'notes' });
    await send({ kind: ToHost.TableEdit, id: 'notes', block: 0, op: 'create', changes: { title: 'Third' } });
    await send({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview).at(-1)!.token });
    await send({ kind: ToHost.TableEdit, id: 'notes', block: 0, op: 'remove', row: 0 });
    expect(of(ToView.ActionPreview).at(-1)).toMatchObject({ target: 'remove() in .feega/views/notes.functions.mjs', payload: [{ id: 1 }] });
    await send({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview).at(-1)!.token });

    expect(JSON.parse(await readFile(join(root, 'data/notes.json'), 'utf8')).map((r: { title: string }) => r.title)).toEqual(['Second', 'Third']);
  });

  it('refuses an edit of a column outside the allow-list, a key, or an operation the table does not offer', async () => {
    const { send, of, approve, result } = await rig();
    await approve();
    await result();
    await send({ ...edit, changes: { id: 9 } });
    await send({ ...edit, changes: { title: { nested: true } } });
    await send({ ...edit, op: 'wipe' });
    await send({ ...edit, row: 99 });

    expect(of(ToView.ActionDone).map((d) => d.message).slice(1)).toEqual(['"id" is not editable in this table', 'The change has to be single values', 'This table does not allow to wipe rows', 'That row is no longer there. Refresh the view']);
    expect(of(ToView.ActionPreview)).toHaveLength(0);
  });

  it('runs one call per confirmation, and a token only once', async () => {
    const { send, of, approve, result, runner } = await rig();
    await approve();
    await result();
    await send({ kind: ToHost.ActionEnable, id: 'notes' });
    await send(edit);
    await send({ ...edit, row: 1 });
    runner.mockClear();
    const [first] = of(ToView.ActionPreview);
    await send({ kind: ToHost.ActionConfirm, token: first.token });
    await send({ kind: ToHost.ActionConfirm, token: first.token });

    expect(runner.mock.calls.filter(([call]) => call.fn === 'update')).toHaveLength(1);
    expect(of(ToView.ActionDone).at(-1)).toMatchObject({ ok: false, message: 'That confirmation expired. Click the action again' });
  });

  it('stops asking for a function when the user ticks do not ask again, until the file changes', async () => {
    const { send, of, approve, result, root, gate } = await rig();
    await approve();
    await result();
    await send({ kind: ToHost.ActionEnable, id: 'notes' });
    await send(edit);
    await send({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview)[0].token, quiet: true });
    const previews = of(ToView.ActionPreview).length;
    await send({ ...edit, changes: { title: 'Again' } });

    expect(of(ToView.ActionPreview)).toHaveLength(previews);
    expect(of(ToView.ActionDone).at(-1)).toMatchObject({ ok: true });

    await writeFile(join(root, '.feega/views/notes.functions.mjs'), `${FUNCTIONS}\n// edited`);
    const key = (await result()).functions.key;
    await send({ kind: ToHost.FnApprove, id: 'notes', key });

    expect(gate.muted('notes', key, 'update')).toBe(false);
    expect(gate.writes('notes', key)).toBe(false);
  });

  it('refuses to run a previewed call when the file changed after the preview', async () => {
    const { send, of, approve, result, root, runner } = await rig();
    await approve();
    await result();
    await send({ kind: ToHost.ActionEnable, id: 'notes' });
    await send(edit);
    await writeFile(join(root, '.feega/views/notes.functions.mjs'), `${FUNCTIONS}\n// swapped in after the preview`);
    runner.mockClear();
    await send({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview)[0].token });

    expect(of(ToView.ActionDone).at(-1)).toMatchObject({ ok: false, message: expect.stringMatching(/off|not approved|changed/) });
    expect(runner).not.toHaveBeenCalled();
  });
});

describe('5. the input and the output are checked', () => {
  it('validates the input against the shape the spec declares', async () => {
    const { send, of, approve, result, root } = await rig();
    await writeFile(join(root, '.feega/views/notes.json'), JSON.stringify({ ...view, functions: { ...view.functions, args: { ping: ['string'] } } }));
    await approve();
    await result();
    await send({ kind: ToHost.ActionEnable, id: 'notes' });
    await send({ kind: ToHost.ActionPrepare, id: 'notes', block: 2 });
    await send({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview)[0].token });

    expect(of(ToView.ActionDone).at(-1)).toMatchObject({ ok: false, message: 'Input 1 of ping must be string' });
  });

  it('turns an answer that is not a list of rows into an error block', async () => {
    const { approve, result } = await rig();
    await approve();
    const shown = await result();

    expect(shown.blocks[4]).toMatchObject({ kind: ResultKind.Error, problem: 'broken must return a list of objects, one per row' });
  });

  it('strips control characters from the rows and leaves markup as plain text', async () => {
    const { approve, result } = await rig();
    await approve();
    const shown = await result();

    expect(shown.blocks[3].rows[0].title).toBe('<img src=x onerror=alert(1)>bell');
  });
});

describe('6. teammates', () => {
  const teammate = { id: 'notes', by: { userId: 'u2', name: 'Teammate' } };

  it('can run an approved write only after confirming it themselves, and the log names who', async () => {
    const { send, of, approve, result, log } = await rig();
    await approve();
    await result();
    await send({ kind: ToHost.ActionEnable, id: 'notes' });
    await send({ ...edit, by: teammate.by });
    await send({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview)[0].token });
    expect(of(ToView.ActionDone).at(-1)).toMatchObject({ ok: false, message: 'Someone else asked for this. Ask again to confirm it yourself' });
    await send({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview)[0].token, by: teammate.by });

    expect(of(ToView.ActionDone).at(-1)).toMatchObject({ ok: true });
    expect((await log()).at(-1)).toMatchObject({ actor: 'u2', target: 'update() in .feega/views/notes.functions.mjs' });
  });

  it('cannot run anything while the file is not approved', async () => {
    const { send, of, runner } = await rig();
    await send({ ...edit, by: teammate.by });

    expect(of(ToView.ActionDone)[0]).toMatchObject({ ok: false });
    expect(runner).not.toHaveBeenCalled();
  });
});

describe('7. the audit log', () => {
  it('appends one line per run with time, actor, function, input hash, outcome and duration, and never a secret', async () => {
    const { send, of, approve, result, log } = await rig();
    await approve();
    await result();
    await send({ kind: ToHost.ActionEnable, id: 'notes' });
    await send({ kind: ToHost.ActionPrepare, id: 'notes', block: 0, rowAction: 0, row: 0 });
    await send({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview).at(-1)!.token });
    const first = (await log()).at(-1);
    await send(edit);
    await send({ kind: ToHost.ActionConfirm, token: of(ToView.ActionPreview).at(-1)!.token });
    const lines = await log();

    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(lines.find((line) => line.target.startsWith('ping()'))).toEqual(first);
    expect(first).toMatchObject({ actor: 'owner', target: 'ping() in .feega/views/notes.functions.mjs', ok: true, input: expect.stringMatching(/^[0-9a-f]{16}$/), ms: expect.any(Number), at: expect.any(String) });
    expect(JSON.stringify(lines)).not.toContain('sekret-token');
    expect(JSON.stringify(lines)).not.toContain('hunter2');
  });
});
