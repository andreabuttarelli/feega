import { describe, expect, it } from 'vitest';
import { emptySaved, freshAutosave, type SavedStore, type SavedWork } from './autosave';
import { cleaningOf } from './clean-live';
import { cleanSaved } from './clean-saved';
import { memoryCopies } from './copy';
import type { Mail } from './alert-mail';
import { fakeGithub } from './testing/fake-github-write';

const NOW = Date.UTC(2026, 11, 22);
const DAY = 86_400_000;

function world(saved: SavedWork, connected = true) {
  const rows = new Map([['p1', saved]]);
  const store: SavedStore = { get: async (id) => rows.get(id) ?? null, put: async (id, value) => void rows.set(id, value), list: async () => [...rows].map(([projectId, value]) => ({ projectId, repo: 'acme/site', saved: value })) };
  const gh = fakeGithub();
  const sent: Mail[] = [];
  const cleaning = cleaningOf({
    saved: store,
    copies: memoryCopies(),
    github: async () => (connected ? { ...gh, baseEntries: async () => [] } : null),
    mailer: { emailOf: async () => 'ada@example.com', send: async (mail) => void sent.push(mail), origin: 'https://oh.feega.app' },
    creatorOf: async () => 'ada',
    nowMs: () => NOW
  });

  return { cleaning, gh, rows, sent };
}

describe('cleaning against the real ports', () => {
  it('deletes the autosave ref of work that reached the default branch', async () => {
    const { cleaning, gh, rows } = world({ ...emptySaved('org-1', 'b', NOW), ref: 'refs/feega/autosave/a', lastSha: 'c0de0001' });
    gh.merged.add('c0de0001');
    await cleanSaved(cleaning);

    expect(gh.deleted).toEqual(['refs/feega/autosave/a']);
    expect(rows.get('p1')?.ref).toBe('');
  });

  it('keeps everything when GitHub is not connected', async () => {
    const { cleaning, gh } = world({ ...emptySaved('org-1', 'b', NOW), ref: 'refs/feega/autosave/a', lastSha: 'c0de0001' }, false);
    await cleanSaved(cleaning);

    expect(gh.deleted).toEqual([]);
  });

  it('emails the creator once when an unclaimed copy passes 14 days', async () => {
    const copy = { path: 'c1', expiresAtMs: NOW - 2 * DAY };
    const { cleaning, sent } = world({ ...emptySaved('org-1', 'b', NOW), autosave: freshAutosave('tree', NOW), lastSha: 'c0de0001', copy });
    await cleanSaved(cleaning);
    await cleanSaved(cleaning);

    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('ada@example.com');
  });
});
