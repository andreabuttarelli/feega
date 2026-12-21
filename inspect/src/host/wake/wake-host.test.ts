import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { listProposals } from '../proposals/proposal-store';
import { loadSignals, saveSignals } from '../signals/signal-store';
import { fileBook } from '../ask-first/book';
import { WakeResult } from './wake';
import { DEFAULTS } from './settings';
import { settingsStore, wakeOnce } from './wake-host';

const git = (root: string, ...args: string[]) => execFileSync('git', ['-c', 'user.email=a@b.c', '-c', 'user.name=t', ...args], { cwd: root, encoding: 'utf8' }).trim();

function project(): string {
  const root = mkdtempSync(join(tmpdir(), 'wake-host-'));
  git(root, 'init', '-q');
  writeFileSync(join(root, 'a.txt'), 'one');
  git(root, 'add', '.');
  git(root, 'commit', '-q', '-m', 'one');

  return root;
}

const host = (root: string) => ({ root, launcher: join(root, 'no-launcher'), env: {} });

describe('wakeOnce on a real project', () => {
  it('is idle before the editor ever recorded a baseline', async () => {
    const root = project();

    expect(await wakeOnce(host(root))).toBe(WakeResult.Idle);
    expect(await listProposals(root)).toEqual([]);
  });

  it('is idle when nothing changed since the baseline, and leaves no proposal', async () => {
    const root = project();
    await saveSignals(root, { baseline: { head: git(root, 'rev-parse', 'HEAD'), routes: [] }, requested: [], pending: [] });

    expect(await wakeOnce(host(root))).toBe(WakeResult.Idle);
    expect((await loadSignals(root)).pending).toEqual([]);
    expect(await listProposals(root)).toEqual([]);
  });

  it('asks in the book instead of starting an agent, and settles the request', async () => {
    const root = project();
    await saveSignals(root, { baseline: { head: 'old', routes: [] }, requested: [], pending: [] });

    expect(await wakeOnce(host(root))).toBe(WakeResult.Asked);
    expect(await listProposals(root)).toEqual([]);
    expect((await loadSignals(root)).pending).toEqual([]);
    expect((await fileBook(() => root).load()).pending).toEqual([expect.objectContaining({ agent: 'developer', delivered: false, open: true })]);
  });

  it('keeps a waiting request, and says why, while paused', async () => {
    const root = project();
    await saveSignals(root, { baseline: { head: 'old', routes: [] }, requested: [], pending: [] });
    await settingsStore(root).save({ ...DEFAULTS, pausedUntil: Date.now() + 3600_000 });
    await wakeOnce(host(root));
    const state = await loadSignals(root);

    expect(state.pending).toHaveLength(1);
    expect((await settingsStore(root).load()).held).toBe('paused');
    expect(await listProposals(root)).toEqual([]);
  });
});
