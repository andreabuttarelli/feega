import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { ToView, type ViewMessage } from '../../messages';
import { loadAgents } from '../agent-files';
import { agentImportHost, type ImportState } from './host';

const FIXTURES = fileURLToPath(new URL('../../../test/fixtures/agent-import', import.meta.url));

let dir = '';

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function setup() {
  dir = await mkdtemp(join(tmpdir(), 'feega-import-host-'));
  const root = join(dir, 'repo');
  const home = join(dir, 'home');
  await cp(join(FIXTURES, 'repo'), root, { recursive: true });
  await cp(join(FIXTURES, 'home'), home, { recursive: true });
  const posted: ViewMessage[] = [];
  let defsSent = 0;
  let state: ImportState = { ignored: [], asked: false };
  const host = agentImportHost({ root: () => root, home, installed: () => ['claude'], fallback: () => 'claude', state: { load: () => state, save: (next) => void (state = next) }, post: (message) => void posted.push(message), sendDefs: async () => void (defsSent += 1) });
  const lastFound = () => posted.filter((message) => message.kind === ToView.AgentsFound).at(-1) as Extract<ViewMessage, { kind: ToView.AgentsFound }>;

  return { root, host, lastFound, defsSent: () => defsSent, state: () => state };
}

describe('agentImportHost', () => {
  it('posts what was found and that nobody was asked yet', async () => {
    const { host, lastFound } = await setup();

    await host.show();

    expect(lastFound().found.length).toBeGreaterThan(5);
    expect(lastFound().asked).toBe(false);
  });

  it('imports the chosen ones, refreshes the roster and the list', async () => {
    const { root, host, lastFound, defsSent } = await setup();

    await host.add(['.claude/agents/reviewer.md', '.claude/agents/planner.md']);

    expect((await loadAgents(root)).map((agent) => agent.slug).sort()).toEqual(['code-reviewer', 'planner']);
    expect(defsSent()).toBe(1);
    expect(lastFound().found.map((each) => each.ref)).not.toContain('.claude/agents/planner.md');
  });

  it('remembers ignored ones and marks the question as answered', async () => {
    const { host, lastFound, state } = await setup();

    await host.ignore(['AGENTS.md']);

    expect(lastFound().found.map((each) => each.ref)).not.toContain('AGENTS.md');
    expect(state()).toEqual({ ignored: ['AGENTS.md'], asked: true });
  });

  it('marks the question as answered on its own while keeping every found agent', async () => {
    const { host, lastFound } = await setup();

    await host.show();
    const before = lastFound().found;

    await host.answered();

    expect(lastFound().asked).toBe(true);
    expect(lastFound().found).toEqual(before);
  });

  it('awaits async state persistence before posting the refreshed state', async () => {
    dir = await mkdtemp(join(tmpdir(), 'feega-import-host-'));
    const root = join(dir, 'repo');
    const home = join(dir, 'home');
    await cp(join(FIXTURES, 'repo'), root, { recursive: true });
    await cp(join(FIXTURES, 'home'), home, { recursive: true });
    const posted: ViewMessage[] = [];
    let state: ImportState = { ignored: [], asked: false };
    const host = agentImportHost({
      root: () => root,
      home,
      installed: () => ['claude'],
      fallback: () => 'claude',
      state: {
        load: () => state,
        save: async (next) => {
          await new Promise((resolve) => setTimeout(resolve, 10));
          state = next;
        }
      },
      post: (message) => void posted.push(message),
      sendDefs: async () => undefined
    });

    await host.answered();

    const last = posted.filter((message) => message.kind === ToView.AgentsFound).at(-1) as Extract<ViewMessage, { kind: ToView.AgentsFound }>;
    expect(last.asked).toBe(true);
    expect(last.found.length).toBeGreaterThan(5);
  });

  it('posts the ignored ones and restores them on request', async () => {
    const { host, lastFound } = await setup();

    await host.ignore(['AGENTS.md']);
    expect(lastFound().ignored.map((each) => each.ref)).toEqual(['AGENTS.md']);

    await host.restore(['AGENTS.md']);

    expect(lastFound().ignored).toEqual([]);
    expect(lastFound().found.map((each) => each.ref)).toContain('AGENTS.md');
  });

  it('rescanning clears ignored agents and re-offers them', async () => {
    const { host, lastFound, state } = await setup();

    await host.ignore(['AGENTS.md']);
    expect(lastFound().found.map((each) => each.ref)).not.toContain('AGENTS.md');

    await host.rescan();

    expect(state()).toEqual({ ignored: [], asked: false });
    expect(lastFound().asked).toBe(false);
    expect(lastFound().found.map((each) => each.ref)).toContain('AGENTS.md');
  });
});
