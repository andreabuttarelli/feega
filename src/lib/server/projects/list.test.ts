import { describe, expect, it } from 'vitest';
import { fakeDb } from '$lib/server/cloud/testing/fake-db';
import { PRESENCE_WINDOW_MS } from '$lib/cloud/links';
import { projectsOf } from './list';

const ORG = 'org-1';
const NOW = new Date('2026-12-03T10:00:00Z');
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const HOUR = 3_600_000;

const project = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  org_id: ORG,
  name: id,
  framework: 'next',
  repo: null,
  branch: null,
  created_by: 'ada',
  last_opened_at: ago(10 * HOUR),
  last_edited_at: null,
  last_edited_by: null,
  last_edited_by_name: null,
  ...over
});

const presence = (projectId: string, userId: string, over: Record<string, unknown> = {}) => ({
  project_id: projectId,
  org_id: ORG,
  user_id: userId,
  user_name: userId,
  surface: 'local',
  device: 'Mac',
  since: ago(60_000),
  last_seen_at: ago(30_000),
  ...over
});

describe('projectsOf', () => {
  it('puts projects with people active now first, then the most recent', async () => {
    const db = fakeDb({
      team_projects: [
        project('old', { last_opened_at: ago(30 * HOUR) }),
        project('recent', { last_opened_at: ago(1 * HOUR) }),
        project('busy', { last_opened_at: ago(50 * HOUR) }),
        project('edited', { last_opened_at: ago(40 * HOUR), last_edited_at: ago(2 * HOUR) })
      ],
      project_presence: [presence('busy', 'marco')]
    });

    const list = await projectsOf(ORG, 'ada', db, NOW);

    expect(list.map((entry) => entry.id)).toEqual(['busy', 'recent', 'edited', 'old']);
  });

  it('lists only presence inside the window, with who, where, device and since', async () => {
    const db = fakeDb({
      team_projects: [project('shop')],
      profiles: [{ id: 'marco', name: 'Marco', email: 'm@x.test', avatar_upload_url: 'https://s.co/m.webp' }],
      project_presence: [
        presence('shop', 'marco', { user_name: 'Marco', device: 'MacBook', since: ago(120_000) }),
        presence('shop', 'ada', { surface: 'cloud', device: null, user_name: 'Ada' }),
        presence('shop', 'gone', { last_seen_at: ago(PRESENCE_WINDOW_MS + 1) })
      ]
    });

    const [entry] = await projectsOf(ORG, 'ada', db, NOW);

    expect(entry.presence).toHaveLength(2);
    expect(entry.presence).toContainEqual({ userId: 'marco', name: 'Marco', avatar: 'https://s.co/m.webp', surface: 'local', device: 'MacBook', since: ago(120_000) });
    expect(entry.presence).toContainEqual({ userId: 'ada', name: 'Ada', avatar: null, surface: 'cloud', device: null, since: ago(60_000) });
  });

  it('reports the sandbox state of each project, none when it has no row', async () => {
    const db = fakeDb({ team_projects: [project('shop'), project('other')], cloud_sandboxes: [{ project_id: 'shop', org_id: ORG, state: 'stopped' }] });

    const list = await projectsOf(ORG, 'ada', db, NOW);

    expect(list.find((entry) => entry.id === 'shop')?.sandbox).toBe('stopped');
    expect(list.find((entry) => entry.id === 'other')?.sandbox).toBeNull();
  });

  it('counts live links and their joined viewers per project', async () => {
    const future = new Date(NOW.getTime() + HOUR).toISOString();
    const db = fakeDb({
      team_projects: [project('shop'), project('other')],
      share_sessions: [
        { id: 'empty', org_id: ORG, team_project_id: 'shop', status: 'live', expires_at: future, last_seen_at: null },
        { id: 's1', org_id: ORG, team_project_id: 'shop', status: 'live', expires_at: future, last_seen_at: ago(HOUR) },
        { id: 's2', org_id: ORG, team_project_id: 'shop', status: 'live', expires_at: future, last_seen_at: ago(HOUR) },
        { id: 's3', org_id: ORG, team_project_id: 'shop', status: 'closed', expires_at: future, last_seen_at: ago(HOUR) },
        { id: 's4', org_id: ORG, team_project_id: 'shop', status: 'live', expires_at: ago(HOUR), last_seen_at: ago(HOUR) },
        { id: 's5', org_id: ORG, team_project_id: null, status: 'live', expires_at: future, last_seen_at: ago(HOUR) }
      ],
      share_members: [
        { session_id: 's1', user_id: 'a', removed_at: null },
        { session_id: 's1', user_id: 'b', removed_at: null },
        { session_id: 's2', user_id: 'c', removed_at: ago(HOUR) },
        { session_id: 's3', user_id: 'd', removed_at: null }
      ]
    });

    const list = await projectsOf(ORG, 'ada', db, NOW);

    expect(list.find((entry) => entry.id === 'shop')?.links).toEqual({ live: 2, viewers: 2 });
    expect(list.find((entry) => entry.id === 'other')?.links).toEqual({ live: 0, viewers: 0 });
    expect(list.find((entry) => entry.id === 'shop')?.liveLinkId).toBe('s1');
    expect(list.find((entry) => entry.id === 'other')?.liveLinkId).toBeNull();
  });

  it('reports who edited last and hides other orgs', async () => {
    const db = fakeDb({
      team_projects: [
        project('shop', { last_edited_at: ago(HOUR), last_edited_by: 'ada', last_edited_by_name: 'Ada' }),
        project('foreign', { org_id: 'org-2' })
      ]
    });

    const list = await projectsOf(ORG, 'ada', db, NOW);

    expect(list).toHaveLength(1);
    expect(list[0].lastEditedBy).toEqual({ id: 'ada', name: 'Ada', avatar: null });
    expect(list[0].lastEditedAt).toBe(ago(HOUR));
  });
});

describe('projectsOf carried work', () => {
  it('reads when the work was carried, and says none when the column has no value or does not exist', async () => {
    const db = fakeDb({ team_projects: [project('carried', { carry_ready_at: ago(HOUR) }), project('plain')] });

    const list = await projectsOf(ORG, 'ada', db, NOW);

    expect(list.find((entry) => entry.id === 'carried')?.carryReadyAt).toBe(ago(HOUR));
    expect(list.find((entry) => entry.id === 'plain')?.carryReadyAt).toBeNull();
  });
});
