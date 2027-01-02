import { describe, expect, it } from 'vitest';
import { ComputerOpen, httpAccountComputers, openComputerSession } from './account-computers';

const BASE = 'https://oh.feega.app';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const machines = [
  { id: 'mine', name: 'This Mac', kind: 'own', online: true, isOwner: true, paired: true, remote: true, lastSeenAt: null, platform: 'darwin' },
  { id: 'other', name: 'Studio Mac', kind: 'own', online: true, isOwner: true, paired: true, remote: true, lastSeenAt: null, platform: 'darwin' },
  { id: 'sleepy', name: 'Laptop', kind: 'own', online: false, isOwner: true, paired: true, remote: true, lastSeenAt: null, platform: 'darwin' },
  { id: 'team', name: 'Team Mac', kind: 'own', online: true, isOwner: false, paired: true, remote: true, lastSeenAt: null, platform: 'darwin' },
  { id: 'cloud', name: 'Cloud 1', kind: 'cloud', online: true, isOwner: true, paired: true, remote: true, lastSeenAt: null, platform: null },
  { id: 'unpaired', name: 'New Mac', kind: 'own', online: true, isOwner: true, paired: false, remote: true, lastSeenAt: null, platform: 'darwin' }
];

describe('the computers of my account', () => {
  it('lists only my other paired own computers, with whether they are online', async () => {
    const list = httpAccountComputers({
      base: BASE,
      token: async () => 'jwt',
      ownId: async () => 'mine',
      fetch: async () => json({ machines })
    });

    expect(await list()).toEqual([
      { id: 'other', name: 'Studio Mac', online: true },
      { id: 'sleepy', name: 'Laptop', online: false }
    ]);
  });

  it('asks nothing when signed out and gives up when nothing answers', async () => {
    const signedOut = httpAccountComputers({ base: BASE, token: async () => null, fetch: async () => Promise.reject(new Error('unused')) });
    expect(await signedOut()).toBeNull();

    const silent = httpAccountComputers({ base: BASE, token: async () => 'jwt', timeoutMs: 5, fetch: (_url, init) => new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('slow')))) });
    expect(await silent()).toBeNull();
  });

  it('carries the projects of a computer when the server sends them', async () => {
    const projects = [{ key: '0123456789abcdef', name: 'Shop', open: true }];
    const list = httpAccountComputers({
      base: BASE,
      token: async () => 'jwt',
      ownId: async () => 'mine',
      fetch: async () => json({ machines: [{ ...machines[1], projects }] })
    });

    expect(await list()).toEqual([{ id: 'other', name: 'Studio Mac', online: true, projects }]);
  });
});

describe('opening the editor of another computer', () => {
  const open = (fetch: typeof globalThis.fetch, timeoutMs = 1000) => openComputerSession({ base: BASE, token: async () => 'jwt', hostId: 'other', timeoutMs, fetch });

  it('returns the one-time address and the editor origin', async () => {
    const answer = await open(async () => json({ url: `${BASE}/mobile/enter?code=c1`, editorOrigin: 'https://other.feega.cloud' }));

    expect(answer).toEqual({ ok: true, url: `${BASE}/mobile/enter?code=c1`, editorOrigin: 'https://other.feega.cloud' });
  });

  it('refuses an address or origin that is not http', async () => {
    expect(await open(async () => json({ url: 'javascript:alert(1)', editorOrigin: 'https://other.feega.cloud' }))).toEqual({ ok: false, reason: ComputerOpen.Unavailable });
    expect(await open(async () => json({ url: `${BASE}/mobile/enter?code=c1`, editorOrigin: 'file:///etc/passwd' }))).toEqual({ ok: false, reason: ComputerOpen.Unavailable });
  });

  const refused: [string, number][] = [
    ['remote_off', 403],
    ['not_paired', 409],
    ['editor_not_allowed', 403],
    ['host_offline', 503]
  ];

  it.each(refused)('says to open the project and click the phone icon when the answer is %s', async (error, status) => {
    expect(await open(async () => json({ error }, status))).toEqual({ ok: false, reason: ComputerOpen.Refused });
  });

  it('gives up after a limit so a retry is possible', async () => {
    const answer = await open((_url, init) => new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('slow')))), 5);

    expect(answer).toEqual({ ok: false, reason: ComputerOpen.Unavailable });
  });

  it('asks the server for the project of the computer', async () => {
    let body: unknown = null;
    const answer = await openComputerSession({
      base: BASE,
      token: async () => 'jwt',
      hostId: 'other',
      project: '0123456789abcdef',
      fetch: (async (_url: string, init?: RequestInit) => {
        body = JSON.parse(String(init?.body));
        return json({ url: `${BASE}/mobile/enter?code=c1`, editorOrigin: 'https://other.feega.cloud' });
      }) as typeof fetch
    });

    expect(answer).toMatchObject({ ok: true });
    expect(body).toEqual({ host: 'other', project: '0123456789abcdef' });
  });

  it('shows a computer without the ending its network adds', async () => {
    const machines = ['studio.home', 'laptop.local', 'my.site'].map((name, at) => ({ id: `c${at}`, name, kind: 'own', online: true, isOwner: true, paired: true }));
    const list = httpAccountComputers({ base: 'https://oh.feega.app', token: async () => 't', fetch: (async () => Response.json({ machines })) as typeof fetch });

    expect((await list())?.map((one) => one.name)).toEqual(['studio', 'laptop', 'my.site']);
  });
});
