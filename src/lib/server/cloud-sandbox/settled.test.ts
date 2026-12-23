import { describe, expect, it } from 'vitest';
import { memorySaved, Verdict } from './autosave';
import type { AutosaveDeps } from './autosave-all';
import type { SandboxRow } from './ledger-db';
import { settle } from './settled';
import { SandboxState } from './states';
import { fakeBox } from './testing/fake-box';
import { fakeGithub } from './testing/fake-github-write';

const row = (over: Partial<SandboxRow> = {}): SandboxRow => ({ id: 'r1', orgId: 'org-1', projectId: 'p1', repo: 'acme/site', providerName: 'box-1', state: SandboxState.Running, baseSha: 'abc123', ...over }) as SandboxRow;

function world(rows: SandboxRow[]) {
  const box = fakeBox({ 'a.txt': 'one' });
  const gh = fakeGithub();
  const saved = memorySaved();
  const deps: AutosaveDeps = {
    store: { live: async () => rows },
    provider: { run: async (_name: string, command: { args?: string[] }) => ({ exitCode: 0, stderr: '', stdout: await box.run(command.args!.join(' ')) }) } as never,
    saved,
    github: async () => ({ ...gh, baseEntries: async () => [] }),
    nowMs: () => 1_000_000
  };

  return { box, deps, saved };
}

describe('a machine saying its work settled', () => {
  it('saves right away what changed seconds ago', async () => {
    const { box, deps, saved } = world([row()]);
    await settle(deps, 'r1');
    box.edit('a.txt', 'two');

    expect(await settle(deps, 'r1')).toBe(Verdict.Save);
    expect((await saved.get('p1'))?.lastSha).not.toBeNull();
  });

  it('ignores a machine that is not running', async () => {
    const { deps } = world([row({ state: SandboxState.Stopped })]);

    expect(await settle(deps, 'r1')).toBeNull();
  });

  it('ignores a sandbox that is not in the ledger', async () => {
    const { deps } = world([row()]);

    expect(await settle(deps, 'other')).toBeNull();
  });
});
