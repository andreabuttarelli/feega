import { afterEach, describe, expect, it, vi } from 'vitest';
import { STREAM_MAX_BYTES, tarballHandler } from './tarball-route';
import { issueTicket, memoryTickets } from './tarball-ticket';

const REPO = 'acme/site';
const SHA = 'a'.repeat(40);
const NOW = 5_000_000;
const GITHUB_TOKEN = 'ghu_secret_token';
const SHORT_LINK = 'https://codeload.github.com/acme/site/legacy.tar.gz/' + SHA + '?token=short';
const ARCHIVE = new Uint8Array([31, 139, 8, 0, 1, 2, 3]);

type Seen = { url: string; authorization: string | null };

function github(over: { archiveLength?: number; apiStatus?: number } = {}) {
  const seen: Seen[] = [];
  const send = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    seen.push({ url, authorization: new Headers(init?.headers).get('authorization') });

    if (url.startsWith('https://api.github.com/')) {
      return over.apiStatus && over.apiStatus !== 302 ? new Response('denied', { status: over.apiStatus }) : new Response(null, { status: 302, headers: { location: SHORT_LINK } });
    }

    return new Response(ARCHIVE, { status: 200, headers: { 'content-length': String(over.archiveLength ?? ARCHIVE.length) } });
  }) as typeof fetch;

  return { seen, send };
}

async function setup(over: Parameters<typeof github>[0] = {}) {
  const store = memoryTickets();
  const hub = github(over);
  const token = await issueTicket({ store, orgId: 'org-1', repo: REPO, sha: SHA, nowMs: NOW });
  const call = (ticket: string | null, query = `repo=${REPO}&sha=${SHA}`) =>
    tarballHandler(new Request(`https://oh.feega.app/api/v1/cloud/sandbox/tarball?${query}`, { headers: ticket ? { authorization: `Bearer ${ticket}` } : {} }), {
      store,
      tokenOf: async (orgId) => (orgId === 'org-1' ? GITHUB_TOKEN : null),
      send: hub.send,
      nowMs: () => NOW + 1
    });

  return { token, call, hub };
}

afterEach(() => vi.restoreAllMocks());

describe('tarball route', () => {
  it('streams the archive with the token kept on the server', async () => {
    const { token, call, hub } = await setup();
    const response = await call(token);

    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(ARCHIVE);
    expect(hub.seen[0]).toEqual({ url: `https://api.github.com/repos/${REPO}/tarball/${SHA}`, authorization: `Bearer ${GITHUB_TOKEN}` });
    expect(hub.seen[1]).toEqual({ url: SHORT_LINK, authorization: null });
  });

  it('answers 401 with no ticket', async () => {
    const { call } = await setup();

    expect((await call(null)).status).toBe(401);
  });

  it('refuses a ticket used twice', async () => {
    const { token, call } = await setup();
    await call(token);

    expect((await call(token)).status).toBe(401);
  });

  it('refuses another repo and another sha', async () => {
    const first = await setup();
    const second = await setup();

    expect((await first.call(first.token, `repo=acme/other&sha=${SHA}`)).status).toBe(403);
    expect((await second.call(second.token, `repo=${REPO}&sha=${'b'.repeat(40)}`)).status).toBe(403);
  });

  it('never reaches GitHub when the ticket is refused', async () => {
    const { call, hub } = await setup();
    await call(null);
    await call('nope');

    expect(hub.seen).toEqual([]);
  });

  it('rejects an unplain repo or sha', async () => {
    const { token, call } = await setup();

    expect((await call(token, `repo=../x&sha=${SHA}`)).status).toBe(400);
    expect((await call(token, `repo=${REPO}&sha=main`)).status).toBe(400);
  });

  it('hands over the short link when the archive is too big', async () => {
    const { token, call } = await setup({ archiveLength: STREAM_MAX_BYTES + 1 });
    const response = await call(token);

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(SHORT_LINK);
    expect(JSON.stringify([...response.headers])).not.toContain(GITHUB_TOKEN);
  });

  it('answers 502 without relaying GitHub when it refuses', async () => {
    const { token, call } = await setup({ apiStatus: 404 });
    const response = await call(token);

    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain('denied');
  });

  it('never writes the GitHub token to a log or a response', async () => {
    const logs = [vi.spyOn(console, 'log'), vi.spyOn(console, 'error'), vi.spyOn(console, 'warn'), vi.spyOn(console, 'info')];
    const { token, call } = await setup();
    const responses = [await call(token), await call(token), await call(null)];
    const texts = await Promise.all(responses.map((response) => response.text()));

    expect(texts.join('') + JSON.stringify(logs.map((spy) => spy.mock.calls))).not.toContain(GITHUB_TOKEN);
  });
});
