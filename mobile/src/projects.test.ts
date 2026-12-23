import { describe, expect, it, vi } from 'vitest';
import { EmptyAction, Home, LIST_TIMEOUT_MS, NOT_SIGNED_IN, agoOf, emptyActionOf, homeOf, listProjects, noteOf, projectOfHost } from './projects';

describe('projectOfHost', () => {
  const rows = [
    { id: 'p1', name: 'feega-site' },
    { id: 'p2', name: 'shop' }
  ];

  it('names the project a host is linked to', () => {
    expect(projectOfHost({ projectId: 'p2' }, rows)).toBe('shop');
  });

  it('is null when the host has no link or the project is gone', () => {
    expect(projectOfHost({ projectId: null }, rows)).toBeNull();
    expect(projectOfHost({ projectId: 'p9' }, rows)).toBeNull();
  });
});

const NOW = Date.UTC(2026, 11, 20, 12, 0, 0);

const entry = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  name: 'feega-site',
  framework: 'svelte',
  repo: 'acme/site',
  branch: 'main',
  lastOpenedAt: '2026-12-20T11:00:00.000Z',
  lastEditedAt: null,
  lastEditedBy: null,
  presence: [],
  links: { live: 0, viewers: 0 },
  liveLinkId: null,
  sandbox: null,
  ...over
});

describe('agoOf', () => {
  it.each([
    ['2026-12-20T11:59:30.000Z', 'now'],
    ['2026-12-20T11:30:00.000Z', '30m'],
    ['2026-12-20T09:00:00.000Z', '3h'],
    ['2026-12-17T12:00:00.000Z', '3d']
  ])('%s is %s', (iso, label) => {
    expect(agoOf(NOW, iso)).toBe(label);
  });
});

describe('homeOf', () => {
  it('shows the later of opened and edited, and who edited', () => {
    const [row] = homeOf([entry({ lastEditedAt: '2026-12-20T11:45:00.000Z', lastEditedBy: { id: 'u', name: 'Ada', avatar: null } })], NOW);

    expect(row).toMatchObject({ id: 'p1', name: 'feega-site', activity: '15m', by: 'Ada', where: Home.Computer });
  });

  it('puts a project that has a sandbox on Feega Cloud', () => {
    expect(homeOf([entry({ sandbox: 'running' })], NOW)[0].where).toBe(Home.Cloud);
  });

  it('flags the project people are working in right now', () => {
    expect(homeOf([entry({ presence: [{ userId: 'u', name: 'Ada' }] })], NOW)[0].live).toBe(true);
  });

  it('keeps the order the dashboard gives', () => {
    expect(homeOf([entry({ id: 'a' }), entry({ id: 'b' })], NOW).map((row) => row.id)).toEqual(['a', 'b']);
  });
});

describe('listProjects', () => {
  it('reads the projects of the account with the bearer token', async () => {
    const calls: [string, string | undefined][] = [];
    const send = async (url: string, init: { headers: Record<string, string> }) => (calls.push([url, init.headers.authorization]), { ok: true, status: 200, headers: new Headers(), json: async () => ({ projects: [entry()] }) });

    const rows = await listProjects({ base: 'https://oh.feega.app', token: 'jwt', send: send as never }, NOW);

    expect(calls).toEqual([['https://oh.feega.app/api/v1/projects', 'Bearer jwt']]);
    expect(rows).toHaveLength(1);
  });

  it('fails on a server error instead of returning an empty list', async () => {
    const send = async () => ({ ok: false, status: 500, headers: new Headers(), json: async () => ({}) });

    await expect(listProjects({ base: 'https://oh.feega.app', token: 'jwt', send: send as never }, NOW)).rejects.toThrow(/500/);
  });

  it('fails when the server never answers', async () => {
    vi.useFakeTimers();
    const send = () => new Promise<never>(() => undefined);
    const outcome = expect(listProjects({ base: 'https://oh.feega.app', token: 'jwt', send: send as never }, NOW)).rejects.toThrow(/timed out/);

    await vi.advanceTimersByTimeAsync(LIST_TIMEOUT_MS);
    await outcome;
    vi.useRealTimers();
  });

  it('fails at once when nobody is signed in, instead of waiting', async () => {
    await expect(listProjects(null, NOW)).rejects.toThrow(NOT_SIGNED_IN);
  });
});

describe('noteOf', () => {
  it('says to sign in when there is no account', () => {
    expect(noteOf(new Error(NOT_SIGNED_IN), true)).toBe(NOT_SIGNED_IN);
  });

  it('tells no network from a failed load', () => {
    expect(noteOf(new Error('projects: 500'), false)).toBe('No network.');
    expect(noteOf(new Error('projects: 500'), true)).toBe('Could not load projects.');
  });
});

describe('emptyActionOf', () => {
  it('offers sign in, not a retry, when signed out', () => {
    expect(emptyActionOf(NOT_SIGNED_IN)).toBe(EmptyAction.SignIn);
    expect(emptyActionOf('No network.')).toBe(EmptyAction.Retry);
  });
});
