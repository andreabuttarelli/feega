import { describe, expect, it } from 'vitest';
import { fakeDb } from './testing/fake-db';
import { successorOf } from './successor';

const NOW = new Date('2026-12-23T17:00:00Z');
const FUTURE = '2026-12-24T05:00:00Z';
const PROJECT = 'team-project-1';

const row = (id: string, extra: Record<string, unknown> = {}) => ({ id, team_project_id: PROJECT, status: 'live', started_at: '2026-12-23T16:00:00Z', closed_at: null, expires_at: FUTURE, ...extra });

describe('the session that took over from a closed one', () => {
  it('is the live session of the same project, so people in the old link follow it', async () => {
    const db = fakeDb({ share_sessions: [row('old', { status: 'closed', closed_at: '2026-12-23T16:59:00Z' }), row('new', { started_at: '2026-12-23T16:59:00Z' })] });

    expect(await successorOf(db as never, 'old', NOW)).toBe('new');
  });

  it('is the newest when several are live', async () => {
    const db = fakeDb({ share_sessions: [row('old', { status: 'closed' }), row('a', { started_at: '2026-12-23T16:10:00Z' }), row('b', { started_at: '2026-12-23T16:50:00Z' })] });

    expect(await successorOf(db as never, 'old', NOW)).toBe('b');
  });

  it('is nothing for a session still live', async () => {
    const db = fakeDb({ share_sessions: [row('live'), row('other', { started_at: '2026-12-23T16:59:00Z' })] });

    expect(await successorOf(db as never, 'live', NOW)).toBeNull();
  });

  it('is nothing when another project is live', async () => {
    const db = fakeDb({ share_sessions: [row('old', { status: 'closed' }), row('new', { team_project_id: 'someone-else' })] });

    expect(await successorOf(db as never, 'old', NOW)).toBeNull();
  });

  it('is nothing when the closed session belongs to no team project', async () => {
    const db = fakeDb({ share_sessions: [row('old', { status: 'closed', team_project_id: null }), row('new', { team_project_id: null })] });

    expect(await successorOf(db as never, 'old', NOW)).toBeNull();
  });

  it('is nothing when the live session has expired', async () => {
    const db = fakeDb({ share_sessions: [row('old', { status: 'closed' }), row('new', { expires_at: '2026-12-23T16:30:00Z' })] });

    expect(await successorOf(db as never, 'old', NOW)).toBeNull();
  });
});
