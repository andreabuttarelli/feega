import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyDataProposal, hashOfFile } from '../proposals/data-apply';
import { ProposalState, type Proposal } from '../proposals/proposal';
import { Finding, SLOW_MS, STALE_MS, dataAgent, findingsOf, type DataAgentPorts, type ViewHealth } from './data-agent';
import { parseDashboard } from './dashboard-spec';
import { fnHost } from './fn-host';
import { memoryFnGate } from './fn-gate';

const healthy: ViewHealth = { id: 'posts', title: 'Posts', rows: 10, ms: 50, ageMs: 1000 };

describe('what the data agent notices', () => {
  it('says nothing about a healthy view', () => {
    expect(findingsOf([healthy], [], new Set())).toEqual([]);
  });

  it.each([
    [Finding.Broken, { ...healthy, problem: 'blocks[0].source.path must be a file inside the repository' }],
    [Finding.Failing, { ...healthy, error: 'list timed out after 15 s' }],
    [Finding.Empty, { ...healthy, rows: 0 }],
    [Finding.Stale, { ...healthy, ageMs: STALE_MS }],
    [Finding.Slow, { ...healthy, ms: SLOW_MS }]
  ])('flags a %s view once, naming it', (finding, view) => {
    const found = findingsOf([view], [], new Set());

    expect(found.map((f) => [f.finding, f.view])).toEqual([[finding, 'posts']]);
    expect(found[0].files).toEqual([]);
  });

  it('proposes a read-only view for a data file nobody shows, and a spec the store accepts', () => {
    const [found] = findingsOf([healthy], [{ path: 'content/team.json', format: 'json' }], new Set());

    expect(found.finding).toBe(Finding.NoView);
    expect(found.files.map((f) => f.path)).toEqual(['.feega/views/team.json']);
    expect(parseDashboard(found.files[0].content).ok).toBe(true);
  });

  it('proposes a markdown view for a folder of content files, and a spec the store accepts', () => {
    const [found] = findingsOf([healthy], [{ path: 'content/posts/*.md', format: 'markdown' }], new Set());
    const parsed = parseDashboard(found.files[0].content);

    expect(found).toMatchObject({ finding: Finding.NoView, view: 'posts', line: 'content/posts/*.md has no view yet' });
    expect(found.files.map((f) => f.path)).toEqual(['.feega/views/posts.json']);
    expect(parsed.ok && parsed.dashboard.blocks[0]).toMatchObject({ kind: 'table', source: { kind: 'markdown', glob: 'content/posts/*.md' } });
  });

  it('does not propose a view for a file a view already shows', () => {
    expect(findingsOf([healthy], [{ path: 'content/team.json', format: 'json' }], new Set(['content/team.json']))).toEqual([]);
  });
});

function agent(over: Partial<DataAgentPorts> = {}) {
  const saved: Proposal[] = [];
  const ports: DataAgentPorts = {
    project: 'site',
    health: async () => [{ ...healthy, rows: 0 }],
    candidates: async () => [],
    shown: async () => new Set(),
    existing: async () => saved,
    save: async (p) => void saved.push(p),
    now: () => '2026-12-20T10:00:00.000Z',
    newId: () => `id${saved.length}`,
    ...over
  };

  return { run: () => dataAgent(ports), saved };
}

describe('the data agent', () => {
  it('turns a finding into a ready proposal with the data agent as author', async () => {
    const { run, saved } = agent();

    await run();

    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ agent: 'data', state: ProposalState.Ready, route: '/', data: { finding: Finding.Empty, view: 'posts', files: [] } });
  });

  it('does not repeat a finding that already has a proposal, whatever happened to it', async () => {
    const { run, saved } = agent();

    await run();
    saved[0] = { ...saved[0], state: ProposalState.Discarded };
    await run();

    expect(saved).toHaveLength(1);
  });

  it('only emits proposals: no project file changes, nothing approved or enabled', async () => {
    const root = mkdtempSync(join(tmpdir(), 'data-agent-'));
    mkdirSync(join(root, '.feega/views'), { recursive: true });
    writeFileSync(join(root, '.feega/views/posts.functions.mjs'), 'export async function list() { return []; }\n');
    const gate = memoryFnGate();
    const fns = fnHost({ root: () => root, gate, runner: async () => ({ ok: true, value: [], ms: 0 }) });
    const before = readdirSync(join(root, '.feega/views')).sort();
    const { run, saved } = agent();

    await run();

    expect(readdirSync(join(root, '.feega/views')).sort()).toEqual(before);
    expect(saved.every((p) => p.agent === 'data' && p.state === ProposalState.Ready)).toBe(true);
    expect((await fns.view('posts', { read: [], args: {} })).approved).toBe(false);
  });
});

describe('accepting a data proposal', () => {
  const functionsFile = '.feega/views/posts.functions.mjs';

  async function projectWithApprovedFunctions() {
    const root = mkdtempSync(join(tmpdir(), 'data-accept-'));
    mkdirSync(join(root, '.feega/views'), { recursive: true });
    writeFileSync(join(root, functionsFile), 'export async function list() { return []; }\n');
    const fns = fnHost({ root: () => root, gate: memoryFnGate(), runner: async () => ({ ok: true, value: [], ms: 0 }) });
    const config = { read: [], args: {} };
    const shown = await fns.view('posts', config);
    await fns.approve('posts', config, shown.key);

    return { root, fns, config };
  }

  const proposal = (files: { path: string; content: string }[]): Proposal => ({ id: 'p1', agent: 'data', project: 'site', route: '/', line: 'x', variant: '', signal: { kind: 'data-health', fingerprint: 'k' }, state: ProposalState.Ready, at: '2026-12-20T10:00:00.000Z', data: { finding: Finding.Failing, view: 'posts', files } });

  it('writes the files, and a changed functions file revokes the approval', async () => {
    const { root, fns, config } = await projectWithApprovedFunctions();
    expect((await fns.view('posts', config)).approved).toBe(true);

    const out = await applyDataProposal(root, proposal([{ path: functionsFile, content: 'export async function list() { return [1]; }\n', base: hashOfFile(readFileSync(join(root, functionsFile), 'utf8')) }]));

    expect(out).toEqual({ ok: true });
    expect(readFileSync(join(root, functionsFile), 'utf8')).toContain('[1]');
    expect((await fns.view('posts', config)).approved).toBe(false);
  });

  it.each(['../outside.json', '/etc/passwd', '.feega/views/../../x.json', 'src/app.ts', '.feega/views/sub/dir.json', '.feega/views/x.sh'])('refuses a path outside the views folder: %s', async (path) => {
    const root = mkdtempSync(join(tmpdir(), 'data-refuse-'));

    const out = await applyDataProposal(root, proposal([{ path, content: 'x' }]));

    expect(out.ok).toBe(false);
  });
});
