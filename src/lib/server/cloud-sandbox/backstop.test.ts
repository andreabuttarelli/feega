import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { memorySaved } from './autosave';
import { Backstop, OVERRUN_LIMIT_MS, saveOrCopy, Alert, type BackstopDeps } from './backstop';
import { memoryCopies } from './copy';
import type { SandboxRow } from './ledger-db';
import { GithubRefusal } from './save-out';
import { fakeBox } from './testing/fake-box';
import { fakeGithub } from './testing/fake-github-write';

const NOW = Date.UTC(2026, 11, 22, 12);
const sha = (text: string) => createHash('sha1').update(Buffer.from(text)).digest('hex');
const row = (over: Partial<SandboxRow> = {}): SandboxRow => ({ id: 'r1', orgId: 'org-1', projectId: 'p1', repo: 'acme/site', providerName: 'box-1', baseSha: 'abc123', deadlineAtMs: NOW, ...over }) as SandboxRow;

function world(options: { github?: boolean; copyWorks?: boolean; nowMs?: number } = {}) {
  const box = fakeBox({ 'a.txt': 'one' });
  box.edit('a.txt', 'two');
  const gh = fakeGithub();
  const alerts: { kind: Alert; projectId: string }[] = [];
  const copies = memoryCopies();
  const archive = Buffer.from('tgz');
  const deps: BackstopDeps = {
    provider: {
      run: async (_name: string, command: { args?: string[] }) => {
        const script = command.args!.join(' ');
        if (script.includes('tar czf')) {
          return { exitCode: 0, stderr: '', stdout: options.copyWorks === false ? 'x' : String(archive.length) };
        }
        if (script.includes('feega-copy.tgz')) {
          return { exitCode: 0, stderr: '', stdout: script.includes('cut') ? archive.toString('base64') : '' };
        }

        return { exitCode: 0, stderr: '', stdout: await box.run(script) };
      }
    } as never,
    saved: memorySaved(),
    github: async () => (options.github === false ? null : { ...gh, baseEntries: async () => [{ path: 'a.txt', mode: '100644', sha: sha('one') }] }),
    copies,
    alert: async (r, kind) => void alerts.push({ kind, projectId: r.projectId }),
    nowMs: () => options.nowMs ?? NOW
  };

  return { deps, gh, copies, alerts };
}

describe('the backstop when saving', () => {
  it('stops after a save to GitHub and makes no copy', async () => {
    const { deps, copies } = world();

    expect(await saveOrCopy(deps, row())).toEqual({ stop: true, how: Backstop.Saved });
    expect(copies.held.size).toBe(0);
  });

  it('falls back to the private copy when GitHub is not connected, and may stop', async () => {
    const { deps, copies } = world({ github: false });
    const result = await saveOrCopy(deps, row());

    expect(result).toEqual({ stop: true, how: Backstop.Copied });
    expect(copies.held.size).toBe(1);
    expect((await deps.saved!.get('p1'))?.copy).toMatchObject({ path: expect.stringContaining('org-1/p1/'), expiresAtMs: NOW + 14 * 24 * 3_600_000 });
  });

  it('falls back to the private copy when GitHub refuses the write', async () => {
    const { deps, gh } = world();
    gh.refuse.create = GithubRefusal.NoWrite;

    expect((await saveOrCopy(deps, row())).how).toBe(Backstop.Copied);
  });

  it('keeps the machine on and tells the person once when both fail within the limit', async () => {
    const { deps, alerts } = world({ github: false, copyWorks: false });

    expect(await saveOrCopy(deps, row())).toEqual({ stop: false, how: Backstop.Held });
    expect(await saveOrCopy(deps, row())).toEqual({ stop: false, how: Backstop.Held });
    expect(alerts).toEqual([{ kind: Alert.NotSaved, projectId: 'p1' }]);
  });

  it('stops after six hours past the limit when both fail, and says the work was lost', async () => {
    const { deps, alerts } = world({ github: false, copyWorks: false, nowMs: NOW + OVERRUN_LIMIT_MS });

    expect(await saveOrCopy(deps, row())).toEqual({ stop: true, how: Backstop.Overrun });
    expect(alerts.map((alert) => alert.kind)).toEqual([Alert.Lost]);
  });

  it('tries one last copy at the end even when it already failed', async () => {
    const { deps } = world({ github: false, nowMs: NOW + OVERRUN_LIMIT_MS });

    expect((await saveOrCopy(deps, row())).how).toBe(Backstop.Copied);
  });

  it('has nothing to do when saving is not switched on', async () => {
    const { deps } = world();
    delete deps.saved;

    expect(await saveOrCopy(deps, row())).toEqual({ stop: true, how: Backstop.Off });
  });

  it('has nothing to record for a machine that never got a base commit', async () => {
    const { deps, copies } = world({ github: false });

    expect(await saveOrCopy(deps, row({ baseSha: null }))).toEqual({ stop: true, how: Backstop.Off });
    expect(copies.held.size).toBe(0);
  });
});
