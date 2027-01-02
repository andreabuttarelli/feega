import { describe, expect, it } from 'vitest';
import { CloudError, CloudFailure, VisitorRole, cloudApi } from './cloud-api';
import { SyncSurface } from '../../../packages/project-sync/src/sync';

type Call = { url: string; method: string; auth: string | null; body: unknown };

const recorder = (status: number, body: unknown, token: string | null = 'jwt-1') => {
  const calls: Call[] = [];
  const fetchStub = (async (url: string, init: RequestInit) => {
    const headers = new Headers(init.headers);
    calls.push({ url, method: init.method ?? 'GET', auth: headers.get('authorization'), body: init.body ? JSON.parse(String(init.body)) : undefined });
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  return { calls, api: cloudApi({ base: 'https://oh.test', token: async () => token, fetch: fetchStub }) };
};

const comment = { id: 'c1', sessionId: 's1', authorId: 'u1', authorName: 'Ada', body: 'Tighter', selector: 'div.card', sourceFile: 'src/Card.svelte', sourceLine: 4, sourceCol: 2, parentId: null, createdAt: '2026-11-21T10:00:00Z', resolvedAt: null, resolvedBy: null };

describe('cloud api client github line', () => {
  it('reads the GitHub connection of the account with the bearer token', async () => {
    const { api, calls } = recorder(200, { state: 'connected', login: 'ada' });

    expect(await api.github()).toEqual({ link: 'connected', login: 'ada', settingsUrl: 'https://oh.test/app/settings/github' });
    expect(calls[0]).toMatchObject({ url: 'https://oh.test/api/v1/me/github', method: 'GET', auth: 'Bearer jwt-1' });
    expect(api.githubUrl).toBe('https://oh.test/app/settings/github');
  });
});

describe('cloud api client pull request line', () => {
  const PULL = { number: 7, url: 'https://github.com/ada/shop/pull/7', base: 'main', mergeable: false, state: 'dirty' };

  it('asks the team GitHub connection for the open pull request of a branch', async () => {
    const { api, calls } = recorder(200, { pull: PULL });

    expect(await api.pull('ada/shop', 'feat/x')).toEqual(PULL);
    expect(calls[0]).toMatchObject({ url: 'https://oh.test/api/v1/me/github/pull?repo=ada%2Fshop&branch=feat%2Fx', method: 'GET', auth: 'Bearer jwt-1' });
  });

  it('answers null when the branch has no pull request', async () => {
    const { api } = recorder(200, { pull: null });

    expect(await api.pull('ada/shop', 'feat/x')).toBeNull();
  });
});

describe('cloud api client Feega credits', () => {
  it('reads a server that does not know the switch as off', async () => {
    const { api } = recorder(200, { balance: 1, buyUrl: 'https://oh.test/buy' });

    expect((await api.credits()).enabled).toBe(false);
  });

  it('reads the balance and the buy page of the account with the bearer token', async () => {
    const { api, calls } = recorder(200, { balance: 420, packs: [], currency: 'eur', buyUrl: 'https://oh.test/app/settings/billing', enabled: true });

    expect(await api.credits()).toEqual({ balance: 420, buyUrl: 'https://oh.test/app/settings/billing', enabled: true });
    expect(calls[0]).toMatchObject({ url: 'https://oh.test/api/v1/me/credits', method: 'GET', auth: 'Bearer jwt-1' });
  });

  it('reads the credit use of the account by period', async () => {
    const { api, calls } = recorder(200, { by: 'week', periods: [{ start: '2026-12-28', credits: 6 }] });

    expect(await api.creditUse('week' as never)).toEqual([{ start: '2026-12-28', credits: 6 }]);
    expect(calls[0]).toMatchObject({ url: 'https://oh.test/api/v1/me/credits/use?by=week', method: 'GET' });
  });

  it('carries the month and the plan page when the account has monthly plans', async () => {
    const { api } = recorder(200, { balance: 900, monthly: 500, monthlyTotal: 800, renewsAt: '2027-01-23T12:00:00.000Z', plan: true, buyUrl: 'https://oh.test/b#top-up', planUrl: 'https://oh.test/b#ai-credits-plan', enabled: true });

    expect(await api.credits()).toEqual({ balance: 900, monthly: 500, monthlyTotal: 800, renewsAt: '2027-01-23T12:00:00.000Z', plan: true, buyUrl: 'https://oh.test/b#top-up', planUrl: 'https://oh.test/b#ai-credits-plan', enabled: true });
  });

  it('carries the models that stand out', async () => {
    const { api } = recorder(200, { balance: 9, buyUrl: '', enabled: true, edits: { a: 1 }, popular: ['a'], fresh: ['b'] });

    expect(await api.credits()).toMatchObject({ popular: ['a'], fresh: ['b'] });
  });

  it('points the editor models at the metered gateway of the same web app', () => {
    expect(recorder(200, {}).api.gatewayUrl).toBe('https://oh.test/api/v1/ai');
  });
});

describe('cloud api client team drafts', () => {
  const ORIGIN = 'https://cliente.com';

  it('asks which registered site a repository is', async () => {
    const { api, calls } = recorder(200, { ok: true, site: { origin: ORIGIN, slug: 'cliente.com', orgId: 'o1' } });

    expect(await api.siteEdit.match('acme/site', 'feature/x')).toEqual({ origin: ORIGIN, slug: 'cliente.com' });
    expect(calls[0]).toMatchObject({ url: 'https://oh.test/api/v1/site-edit/sites/match?repo=acme%2Fsite&branch=feature%2Fx', method: 'GET', auth: 'Bearer jwt-1' });
  });

  it('answers null when no site matches', async () => {
    const { api } = recorder(200, { ok: true, site: null });

    expect(await api.siteEdit.match('acme/none', 'main')).toBeNull();
  });

  it('lists the drafts of a site and saves one', async () => {
    const drafts = [{ route: '/', original: 'a', text: 'b', by: 'Ada', at: '', status: 'draft' }];
    const { api, calls } = recorder(200, { ok: true, drafts });

    expect(await api.siteEdit.drafts(ORIGIN)).toEqual(drafts);
    await api.siteEdit.saveDraft(ORIGIN, '/', 'a', 'c');

    expect(calls[0].url).toBe('https://oh.test/api/v1/site-edit/drafts?origin=https%3A%2F%2Fcliente.com');
    expect(calls[1]).toMatchObject({ url: 'https://oh.test/api/v1/site-edit/drafts', method: 'PUT', body: { origin: ORIGIN, route: '/', original: 'a', text: 'c' } });
  });

  it('publishes and schedules as the editor surface', async () => {
    const { api, calls } = recorder(200, { ok: true });

    await api.siteEdit.publish(ORIGIN, ['/']);
    await api.siteEdit.schedule(ORIGIN, '2030-01-01T09:00:00.000Z');

    expect(calls.map((call) => [call.url, call.body])).toEqual([
      ['https://oh.test/api/v1/site-edit/publish', { origin: ORIGIN, routes: ['/'], surface: 'editor' }],
      ['https://oh.test/api/v1/site-edit/schedules', { origin: ORIGIN, runAt: '2030-01-01T09:00:00.000Z', surface: 'editor' }]
    ]);
  });

  it('says why the server refused', async () => {
    const { api } = recorder(409, { ok: false, error: 'The text changed in the repo' });

    await expect(api.siteEdit.publish(ORIGIN, ['/'])).rejects.toThrow('The text changed in the repo');
  });
});

describe('cloud api client', () => {
  it('starts a session with the bearer token and the visitor role', async () => {
    const { api, calls } = recorder(201, { id: 's1', url: 'https://s1.sessions.test', hostToken: 'h', expiresAt: '2026-11-21T22:00:00Z' });

    const started = await api.startSession('shop', VisitorRole.Editor, 'org');

    expect(started.id).toBe('s1');
    expect(calls).toEqual([{ url: 'https://oh.test/api/v1/sessions', method: 'POST', auth: 'Bearer jwt-1', body: { projectName: 'shop', visitorRole: 'editor', visibility: 'org' } }]);
  });

  it('sends the team project id with a session when it is known', async () => {
    const { api, calls } = recorder(201, { id: 's1', url: 'u', hostToken: 'h', expiresAt: 'e' });

    await api.startSession('shop', VisitorRole.Viewer, 'link', 'p1');

    expect(calls[0].body).toEqual({ projectName: 'shop', visitorRole: 'viewer', visibility: 'link', teamProjectId: 'p1' });
  });

  it('sends the repo of the folder with the team project', async () => {
    const { api, calls } = recorder(201, { id: 's1', url: 'u', hostToken: 'h', expiresAt: 'e' });

    await api.startSession('shop', VisitorRole.Viewer, 'link', 'p1', 'acme/shop');

    expect(calls[0].body).toEqual({ projectName: 'shop', visitorRole: 'viewer', visibility: 'link', teamProjectId: 'p1', repo: 'acme/shop' });
  });

  it('shows the reason when the session is not linked to the project', async () => {
    const { api } = recorder(409, { error: 'project_repo_mismatch', message: 'Open the project from its own repo.' });

    await expect(api.startSession('shop', VisitorRole.Viewer, 'link', 'p1', 'evil/fork')).rejects.toThrow('Open the project from its own repo.');
  });

  it('reports a project seen and its presence', async () => {
    const { api, calls } = recorder(200, { id: 'p1', ok: true });

    const seen = await api.projectSeen({ name: 'shop', framework: 'next', repo: 'acme/shop', branch: 'main' });
    await api.projectPresence(seen.id, { surface: SyncSurface.Local, device: 'Mac', edited: true });

    expect(calls).toEqual([
      { url: 'https://oh.test/api/v1/projects/seen', method: 'POST', auth: 'Bearer jwt-1', body: { name: 'shop', framework: 'next', repo: 'acme/shop', branch: 'main' } },
      { url: 'https://oh.test/api/v1/projects/p1/presence', method: 'POST', auth: 'Bearer jwt-1', body: { surface: 'local', device: 'Mac', edited: true } }
    ]);
  });

  it('lists the teams of the signed in user', async () => {
    const orgs = [{ id: 'o1', name: 'Acme', slug: 'acme', role: 'owner', active: true }];
    const { api, calls } = recorder(200, { orgs });

    expect(await api.teams()).toEqual(orgs);
    expect(calls).toEqual([{ url: 'https://oh.test/api/v1/orgs', method: 'GET', auth: 'Bearer jwt-1', body: undefined }]);
  });

  it('keeps the chosen team on the account', async () => {
    const { api, calls } = recorder(200, { outcome: 'switched', org_id: 'o2' });

    await api.chooseTeam('o2');

    expect(calls).toEqual([{ url: 'https://oh.test/api/v1/orgs/active', method: 'PUT', auth: 'Bearer jwt-1', body: { org_id: 'o2' } }]);
  });

  it('says so when the team is not the user\'s', async () => {
    const { api } = recorder(404, { outcome: 'not_member' });

    await expect(api.chooseTeam('o9')).rejects.toMatchObject({ failure: CloudFailure.Http, status: 404 });
  });

  it('never calls the network for project sync without a token', async () => {
    const { api, calls } = recorder(200, {}, null);

    await expect(api.projectSeen({ name: 'shop', framework: null, repo: null, branch: null })).rejects.toMatchObject({ failure: CloudFailure.NotSignedIn });
    expect(calls).toEqual([]);
  });

  it('publishes a revision of the editor changes', async () => {
    const { api, calls } = recorder(201, { id: 'r1', number: 1 });

    await api.publishRevision('s1', 'Round one', [{ file: 'src/Card.svelte', prop: 'padding', value: '24px' }]);

    expect(calls).toEqual([{ url: 'https://oh.test/api/v1/sessions/s1/revisions', method: 'POST', auth: 'Bearer jwt-1', body: { summary: 'Round one', changes: [{ file: 'src/Card.svelte', prop: 'padding', value: '24px' }] } }]);
  });

  it('reads the review state of a session', async () => {
    const { api, calls } = recorder(200, { status: 'approved', revision: null, openComments: [] });

    expect(await api.review('s1')).toEqual({ status: 'approved', revision: null, openComments: [] });
    expect(calls[0]).toMatchObject({ url: 'https://oh.test/api/v1/sessions/s1/review', method: 'GET' });
  });

  it('lists the revisions with their status', async () => {
    const { api, calls } = recorder(200, { status: 'open', revisions: [{ id: 'r1', number: 1 }] });

    expect((await api.revisions('s1')).status).toBe('open');
    expect(calls[0].url).toBe('https://oh.test/api/v1/sessions/s1/revisions');
  });

  it('closes a session and returns the snapshot upload url', async () => {
    const { api, calls } = recorder(200, { snapshotUploadUrl: 'https://store/up' });

    expect(await api.closeSession('s1')).toEqual({ snapshotUploadUrl: 'https://store/up' });
    expect(calls[0]).toMatchObject({ url: 'https://oh.test/api/v1/sessions/s1/close', method: 'POST' });
  });

  it('asks for a short host ticket for a session', async () => {
    const { api, calls } = recorder(200, { ticket: 't.t', expiresIn: 60 });

    expect(await api.hostTicket('s1')).toEqual({ ticket: 't.t', expiresIn: 60 });
    expect(calls[0]).toMatchObject({ url: 'https://oh.test/api/v1/sessions/s1/ticket', method: 'POST' });
  });

  it('lists live sessions', async () => {
    const { api, calls } = recorder(200, { sessions: [{ id: 's1' }] });

    expect(await api.liveSessions()).toEqual([{ id: 's1' }]);
    expect(calls[0].url).toBe('https://oh.test/api/v1/sessions?status=live');
  });

  it('lists open comments only when asked', async () => {
    const { api, calls } = recorder(200, { comments: [comment] });

    await api.comments('s1', true);
    await api.comments('s1', false);

    expect(calls.map((c) => c.url)).toEqual(['https://oh.test/api/v1/sessions/s1/comments?open=1', 'https://oh.test/api/v1/sessions/s1/comments']);
  });

  it('posts a comment with its element and source', async () => {
    const { api, calls } = recorder(201, comment);
    const draft = { body: 'Tighter', selector: 'div.card', sourceFile: 'src/Card.svelte', sourceLine: 4, sourceCol: 2 };

    expect(await api.addComment('s1', draft)).toEqual(comment);
    expect(calls[0]).toEqual({ url: 'https://oh.test/api/v1/sessions/s1/comments', method: 'POST', auth: 'Bearer jwt-1', body: draft });
  });

  it('names the visitor a comment is posted for', async () => {
    const { api, calls } = recorder(201, comment);
    const draft = { body: 'Tighter', selector: 'div.card', sourceFile: 'src/Card.svelte', sourceLine: 4, sourceCol: 2 };

    await api.addComment('s1', draft, 'vera');

    expect(calls[0].body).toEqual({ ...draft, as: 'vera' });
  });

  it('resolves a comment with an optional note', async () => {
    const { api, calls } = recorder(200, { ...comment, resolvedAt: 'now' });

    await api.resolve('s1', 'c1', 'Done');

    expect(calls[0]).toMatchObject({ url: 'https://oh.test/api/v1/sessions/s1/comments/c1', method: 'PATCH', body: { resolved: true, note: 'Done' } });
  });

  it('saves a named snapshot', async () => {
    const { api, calls } = recorder(201, { url: 'https://oh.test/s/s1/snap' });

    expect(await api.snapshot('s1', 'v2')).toEqual({ url: 'https://oh.test/s/s1/snap' });
    expect(calls[0]).toMatchObject({ url: 'https://oh.test/api/v1/sessions/s1/snapshots', method: 'POST', body: { name: 'v2' } });
  });

  it('promotes a member', async () => {
    const { api, calls } = recorder(200, {});

    await api.setMember('s1', 'u9', VisitorRole.Editor);

    expect(calls[0]).toMatchObject({ url: 'https://oh.test/api/v1/sessions/s1/members/u9', method: 'POST', body: { role: 'editor' } });
  });

  it('removes a member', async () => {
    const { api, calls } = recorder(200, { ok: true });

    await api.removeMember('s1', 'u9');

    expect(calls[0]).toMatchObject({ url: 'https://oh.test/api/v1/sessions/s1/members/u9', method: 'DELETE' });
  });

  it('refuses without a token and sends nothing', async () => {
    const { api, calls } = recorder(200, {}, null);

    await expect(api.liveSessions()).rejects.toMatchObject({ failure: CloudFailure.NotSignedIn });
    expect(calls).toEqual([]);
  });

  it('maps 402 to plan required', async () => {
    const { api } = recorder(402, { error: 'plan_required' });

    await expect(api.startSession('shop', VisitorRole.Viewer, 'link')).rejects.toMatchObject({ failure: CloudFailure.PlanRequired });
  });

  it('tells a refused user where to upgrade', async () => {
    const { api } = recorder(402, { error: 'seats_required', editors: 1, seats: 0 });

    await expect(api.startSession('shop', VisitorRole.Viewer, 'link')).rejects.toThrow('Live share is part of Feega Cloud. Upgrade at https://oh.test/app/settings/billing');
  });

  it('maps a 402 seats_required to its own failure', async () => {
    const { api } = recorder(402, { error: 'seats_required', editors: 3, seats: 0 });

    await expect(api.startSession('shop', VisitorRole.Viewer, 'link')).rejects.toMatchObject({ failure: CloudFailure.SeatsRequired, status: 402 });
  });

  it('maps a 402 team_required to its own failure', async () => {
    const { api } = recorder(402, { error: 'team_required', editors: 1, seats: 0 });

    await expect(api.startSession('shop', VisitorRole.Viewer, 'org')).rejects.toMatchObject({ failure: CloudFailure.TeamRequired });
  });

  it('reads what the plan lets this editor share', async () => {
    const { api, calls } = recorder(200, { state: 'solo_free', editors: 1, seats: 0, shareLink: true, shareOrg: false });

    expect(await api.cloudPlan()).toEqual({ state: 'solo_free', editors: 1, seats: 0, shareLink: true, shareOrg: false });
    expect(calls[0]).toMatchObject({ url: 'https://oh.test/api/v1/cloud/plan', method: 'GET' });
  });

  it('maps a 402 seats_exhausted to its own failure', async () => {
    const { api } = recorder(402, { error: 'seats_exhausted' });

    await expect(api.setMember('abcdefghij', 'ada', VisitorRole.Editor)).rejects.toMatchObject({ failure: CloudFailure.SeatsExhausted });
  });

  it('fetches the files of a Pro item for one framework', async () => {
    const { api, calls } = recorder(200, { id: 'hover-reveal', version: 'v1', framework: 'svelte', files: [{ path: 'HoverReveal.svelte', content: '<div />' }] });

    expect(await api.libraryPro('hover-reveal', 'svelte')).toEqual([{ path: 'HoverReveal.svelte', content: '<div />' }]);
    expect(calls).toEqual([{ url: 'https://oh.test/api/v1/library/pro/hover-reveal?framework=svelte', method: 'GET', auth: 'Bearer jwt-1', body: undefined }]);
  });

  it('maps a 401 from the server to not signed in', async () => {
    const { api } = recorder(401, { error: 'Invalid or expired token' });

    await expect(api.libraryPro('hover-reveal', 'svelte')).rejects.toMatchObject({ failure: CloudFailure.NotSignedIn });
  });

  it('maps other failures to the status and server message', async () => {
    const { api } = recorder(500, { error: 'boom' });

    const error = await api.liveSessions().catch((e: CloudError) => e);

    expect(error).toMatchObject({ failure: CloudFailure.Http, status: 500, message: 'boom' });
  });
});

describe('cloud api client page shares', () => {
  it('publishes a snapshot and gets the link back', async () => {
    const { api, calls } = recorder(201, { id: 'p1', url: 'https://oh.test/v/abc' });

    expect(await api.pageShares.publish({ title: 'Q4', html: '<p>hi</p>' })).toEqual({ id: 'p1', url: 'https://oh.test/v/abc' });
    expect(calls).toEqual([{ url: 'https://oh.test/api/v1/page-shares', method: 'POST', auth: 'Bearer jwt-1', body: { title: 'Q4', html: '<p>hi</p>' } }]);
  });

  it('revokes a link by its id', async () => {
    const { api, calls } = recorder(200, { revoked: true });

    await api.pageShares.revoke('p1');

    expect(calls).toEqual([{ url: 'https://oh.test/api/v1/page-shares/p1', method: 'DELETE', auth: 'Bearer jwt-1', body: undefined }]);
  });
});


describe('cloud api client lease line', () => {
  it('reports use of the machine and reads how long it has left', async () => {
    const { api, calls } = recorder(200, { stopsInMs: 300000 });

    expect(await api.lease('use')).toEqual({ stopsInMs: 300000 });
    expect(calls[0]).toMatchObject({ url: 'https://oh.test/api/v1/me/lease', method: 'POST', auth: 'Bearer jwt-1', body: { mode: 'use' } });
  });

  it('peeks without reporting use', async () => {
    const { api, calls } = recorder(200, { stopsInMs: null });

    expect(await api.lease('peek')).toEqual({ stopsInMs: null });
    expect(calls[0].body).toEqual({ mode: 'peek' });
  });
});

describe('cloud api client mobile devices', () => {
  it('lists the registered mobile devices of the signed in user', async () => {
    const devices = [{ id: 'd1', platform: 'ios', lastSeenAt: '2026-12-28T10:00:00Z' }];
    const { api, calls } = recorder(200, { devices });

    expect(await api.mobileDevices()).toEqual(devices);
    expect(calls[0]).toMatchObject({ url: 'https://oh.test/api/v1/me/devices', method: 'GET', auth: 'Bearer jwt-1' });
  });
});
