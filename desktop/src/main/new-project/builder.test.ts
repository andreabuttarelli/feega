import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ScaffoldPorts } from '../../../../cli/lib/scaffold/scaffold';
import { nodePorts } from '../../../../cli/lib/scaffold/node-ports';
import type { Catalog } from '../../../../packages/library/src/catalog';
import { BuildFailure, Framework, RequestKind, Source, type BuildLine, type BuildPlan } from '../../../../packages/home-ui/src/new-project/model';
import { looksFor } from '../../../../packages/home-ui/src/new-project/scripted';
import { AcpId } from '../../../../inspect/src/host/ai/acp-agents';
import { builder } from './builder';
import { readFirstRequest } from '../../../../inspect/src/host/first-request';

const request = { text: 'a dashboard to follow the orders of my bakery', kind: RequestKind.Dashboard };
const catalog = { items: [], tokens: [] } as unknown as Catalog;
const NEVER = new AbortController().signal;

const fresh = () => mkdtempSync(join(tmpdir(), 'np-build-'));

const planOf = (folder: string, name = 'Bakery Orders'): BuildPlan => ({ request, look: looksFor(request.text, 0)[1], framework: Framework.ReactVite, folder, name, source: Source.NewLook });

const quiet = (install: ScaffoldPorts['install'] = async () => undefined): ScaffoldPorts => ({ ...nodePorts(), install });

const deferred = () => {
  let resolve = () => {};
  const promise = new Promise<void>((done) => (resolve = done));

  return { promise, resolve };
};

const installUntilAborted = (signal: AbortSignal, onStart: () => void = () => {}): ScaffoldPorts['install'] => () =>
  new Promise((_resolve, reject) => {
    onStart();
    if (signal.aborted) {
      reject(new Error('aborted'));

      return;
    }
    signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
  });

const setup = (ports: ScaffoldPorts, agent: AcpId | null = AcpId.Claude) => {
  const opened: string[] = [];
  const lines: BuildLine[] = [];
  const build = builder({ catalog: async () => catalog, ports: () => ports, agent: () => agent, open: (dir) => void opened.push(dir) });

  return { opened, lines, run: (plan: BuildPlan, signal: AbortSignal = NEVER) => build.build(plan, (line) => lines.push(line), signal) };
};

describe('builder', () => {
  it('writes the project with the look as tokens, opens it and leaves the first request', async () => {
    const folder = fresh();
    const { run, opened } = setup(quiet());
    const result = await run(planOf(folder));
    const dir = join(folder, 'bakery-orders');

    expect(result).toEqual({ ok: true, path: dir });
    expect(readFileSync(join(dir, 'src/index.css'), 'utf8')).toContain('--primary:');
    expect(opened).toEqual([dir]);

    const first = readFirstRequest(dir);
    expect(first?.agent).toBe(AcpId.Claude);
    expect(first?.prompt).toContain(request.text);
    expect(first?.prompt).toContain('--primary');
    expect(first?.prompt).toContain('src/App.tsx');
  });

  it('says each step once, in order, ending on the last', async () => {
    const { run, lines } = setup(quiet());
    await run(planOf(fresh()));

    expect(lines.map((line) => line.step)).toEqual([...lines.map((line) => line.step)].sort((a, b) => a - b));
    expect(lines.at(-1)?.step).toBe(lines.at(-1)?.steps);
  });

  it('never writes into a folder that has files', async () => {
    const folder = fresh();
    mkdirSync(join(folder, 'bakery-orders'));
    writeFileSync(join(folder, 'bakery-orders', 'notes.txt'), 'mine');
    const { run, opened } = setup(quiet());

    expect(await run(planOf(folder))).toEqual({ ok: false, reason: BuildFailure.FolderExists });
    expect(readFileSync(join(folder, 'bakery-orders', 'notes.txt'), 'utf8')).toBe('mine');
    expect(opened).toEqual([]);
  });

  it('writes nothing when no agent is connected', async () => {
    const folder = fresh();
    const { run, opened } = setup(quiet(), null);

    expect(await run(planOf(folder))).toEqual({ ok: false, reason: BuildFailure.AgentGone });
    expect(existsSync(join(folder, 'bakery-orders'))).toBe(false);
    expect(opened).toEqual([]);
  });

  it('removes what it made when the install fails', async () => {
    const folder = fresh();
    const { run, opened } = setup(quiet(async () => Promise.reject(new Error('npm install failed: ENOTFOUND'))));

    expect(await run(planOf(folder))).toEqual({ ok: false, reason: BuildFailure.ScaffoldFailed });
    expect(existsSync(join(folder, 'bakery-orders'))).toBe(false);
    expect(opened).toEqual([]);
  });

  it('stops and cleans up when the person cancels during the install', async () => {
    const folder = fresh();
    const control = new AbortController();
    const started = deferred();
    const { run, opened } = setup(quiet(installUntilAborted(control.signal, started.resolve)));
    const running = run(planOf(folder), control.signal);
    await started.promise;
    control.abort();

    expect(await running).toEqual({ ok: false, reason: BuildFailure.Cancelled });
    expect(existsSync(join(folder, 'bakery-orders'))).toBe(false);
    expect(opened).toEqual([]);
  });

  it('stops and cleans up when the person cancels before the install starts', async () => {
    const folder = fresh();
    const control = new AbortController();
    const { run, opened } = setup(quiet(installUntilAborted(control.signal)));
    control.abort();

    expect(await run(planOf(folder), control.signal)).toEqual({ ok: false, reason: BuildFailure.Cancelled });
    expect(existsSync(join(folder, 'bakery-orders'))).toBe(false);
    expect(opened).toEqual([]);
  });

  it('keeps an empty folder that was already there when the build fails or is cancelled', async () => {
    for (const install of [async () => Promise.reject(new Error('failed')), installUntilAborted(AbortSignal.abort())]) {
      const folder = fresh();
      mkdirSync(join(folder, 'bakery-orders'));
      const { run } = setup(quiet(install));
      await run(planOf(folder));

      expect(existsSync(join(folder, 'bakery-orders'))).toBe(true);
    }
  });
});
