import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { memorySaved } from './autosave';
import { Backstop, saveOrCopy, type BackstopDeps } from './backstop';
import { memoryCopies } from './copy';
import type { SandboxRow } from './ledger-db';
import { GithubRefusal } from './save-out';
import { SandboxState } from './states';
import { fakeBox } from './testing/fake-box';
import { fakeGithub } from './testing/fake-github-write';

const NOW = Date.UTC(2026, 11, 23, 18, 30);
const shaOf = (text: string) => createHash('sha1').update(Buffer.from(text)).digest('hex');
const row = { id: 'r1', orgId: 'org-1', projectId: 'p1', repo: 'anomaliaso/leads', providerName: 'box-1', state: SandboxState.Running, baseSha: 'base0', deadlineAtMs: NOW } as SandboxRow;

function world() {
  const box = fakeBox({ 'a.txt': 'one' });
  const gh = fakeGithub();
  const saved = memorySaved();
  const copies = memoryCopies();
  const run = async (script: string) => (script.includes('tar czf') ? '3' : script.includes('base64 -w0') && script.includes('feega-copy') ? Buffer.from('abc').toString('base64') : box.run(script));
  const deps: BackstopDeps = {
    provider: { run: async (_name: string, command: { args?: string[] }) => ({ exitCode: 0, stderr: '', stdout: await run(command.args!.join(' ')) }) } as never,
    saved,
    copies,
    github: async () => ({ ...gh, baseEntries: async () => [{ path: 'a.txt', mode: '100644', sha: shaOf('one') }] }),
    nowMs: () => NOW
  };

  return { box, gh, saved, copies, deps };
}

describe('saving before a stop', () => {
  it('writes the autosave ref before the visible branch, so the work is on GitHub in both forms', async () => {
    const { box, gh, saved, deps } = world();
    await saveOrCopy(deps, row);
    box.edit('board.json', '{"cards":1}');

    const result = await saveOrCopy(deps, row);

    expect(result.how).toBe(Backstop.Saved);
    expect(gh.moves).toHaveLength(1);
    expect([...gh.refs.keys()].some((ref) => ref.startsWith('feega/'))).toBe(true);
    expect((await saved.get('p1'))?.lastSha).not.toBeNull();
  });

  it('keeps a private copy and says why when GitHub will not let Feega write', async () => {
    const { box, gh, saved, copies, deps } = world();
    await saveOrCopy(deps, row);
    gh.refuse.create = GithubRefusal.NoWrite;
    gh.refuse.move = GithubRefusal.NoWrite;
    box.edit('board.json', '{"cards":1}');

    const result = await saveOrCopy(deps, row);
    const after = await saved.get('p1');

    expect(result.how).toBe(Backstop.Copied);
    expect(after?.lastError).toBe('no-write');
    expect(after?.copy?.path).toBeTruthy();
    expect(copies.held.size).toBe(1);
  });
});
