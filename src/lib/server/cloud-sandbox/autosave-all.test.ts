import { describe, expect, it } from 'vitest';
import type { SandboxRow } from './ledger-db';
import { autosaveAll, autosaveMachine, type AutosaveDeps } from './autosave-all';
import { memorySaved, Urgency } from './autosave';
import { SandboxState } from './states';
import { fakeBox } from './testing/fake-box';
import { fakeGithub } from './testing/fake-github-write';

const row = (over: Partial<SandboxRow> = {}): SandboxRow => ({ id: 'r1', orgId: 'org-1', projectId: 'p1', repo: 'acme/site', providerName: 'box-1', state: SandboxState.Running, baseSha: 'abc123', ...over }) as SandboxRow;

function deps(rows: SandboxRow[], github: AutosaveDeps['github']) {
  const box = fakeBox({ 'a.txt': 'one' });
  const saved = memorySaved();
  const ran: string[] = [];
  const all: AutosaveDeps = {
    store: { live: async () => rows },
    provider: { run: async (name: string, command: { args?: string[] }) => (ran.push(name), { exitCode: 0, stderr: '', stdout: await box.run(command.args!.join(' ')) }) } as never,
    saved,
    github,
    nowMs: () => 1_000_000
  };

  return { all, ran, saved };
}

describe('autosaving every running machine', () => {
  it('does nothing and asks nothing when no machine runs', async () => {
    const { all, ran } = deps([], async () => null);

    expect(await autosaveAll(all)).toEqual({ machines: 0, ticked: 0, noGithub: 0 });
    expect(ran).toEqual([]);
  });

  it('looks at each running machine once', async () => {
    const gh = fakeGithub();
    const { all, ran } = deps([row(), row({ projectId: 'p2', providerName: 'box-2' }), row({ projectId: 'p3', state: SandboxState.Stopped })], async () => ({ ...gh, baseEntries: async () => [] }));

    expect(await autosaveAll(all)).toEqual({ machines: 2, ticked: 2, noGithub: 0 });
    expect(ran.sort()).toEqual(['box-1', 'box-2']);
  });

  it('saves the machines after one that does not answer, and still reports that one', async () => {
    const gh = fakeGithub();
    const { all, saved } = deps([row({ providerName: 'broken' }), row({ projectId: 'p2', providerName: 'box-2' })], async () => ({ ...gh, baseEntries: async () => [] }));
    const run = all.provider.run;
    all.provider = { run: async (name: string, command: never) => (name === 'broken' ? Promise.reject(new Error('broken does not answer')) : run(name, command)) } as never;

    await expect(autosaveAll(all)).rejects.toThrow('broken does not answer');
    expect(await saved.get('p2')).not.toBeNull();
  });

  it('records that GitHub is missing so the page can say so, and does not touch the machine', async () => {
    const { all, ran, saved } = deps([row()], async () => null);

    expect(await autosaveAll(all)).toEqual({ machines: 1, ticked: 0, noGithub: 1 });
    expect((await saved.get('p1'))?.lastError).toBe('github-not-connected');
    expect(ran).toEqual([]);
  });

  it('skips a machine that has no starting point', async () => {
    const gh = fakeGithub();
    const { all } = deps([row({ baseSha: null })], async () => ({ ...gh, baseEntries: async () => [] }));

    expect((await autosaveAll(all)).ticked).toBe(0);
  });

  it('is off when saving is not switched on', async () => {
    const { all } = deps([row()], async () => null);
    delete (all as Partial<AutosaveDeps>).saved;

    expect(await autosaveAll(all)).toEqual({ machines: 0, ticked: 0, noGithub: 0 });
  });
});

describe('saving one machine when it says things settled', () => {
  it('saves a change that is a few seconds old, without waiting for a quiet minute', async () => {
    const gh = fakeGithub();
    const { all, saved } = deps([row()], async () => ({ ...gh, baseEntries: async () => [] }));
    await autosaveMachine(all, row(), Urgency.Quiet);
    expect((await saved.get('p1'))?.lastSha).toBeNull();

    const box = fakeBox({ 'a.txt': 'one', 'new.txt': 'fresh' });
    const sooner = { ...all, provider: { run: async (_name: string, command: { args?: string[] }) => ({ exitCode: 0, stderr: '', stdout: await box.run(command.args!.join(' ')) }) } as never };
    await autosaveMachine(sooner, row(), Urgency.Now);

    expect((await saved.get('p1'))?.lastSha).not.toBeNull();
  });

  it('does nothing for a machine whose GitHub is not connected', async () => {
    const { all, ran } = deps([row()], async () => null);

    expect(await autosaveMachine(all, row(), Urgency.Now)).toBeNull();
    expect(ran).toEqual([]);
  });
});
