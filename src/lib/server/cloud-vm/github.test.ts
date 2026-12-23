import { test } from 'vitest';
import assert from 'node:assert/strict';
import type { Grant } from './grant-cookie';
import { GithubRefusal } from '../cloud-sandbox/save-out';
import { AccessError, GitHubStatus, Readability, RepoRefusal, RepoRefused, authorizeUrl, github, grantOf, installUrlOf, keeperOf } from './github';

type Call = { url: string; method: string; headers: Record<string, string>; body: any };
type Answer = [string, unknown | ((call: Call) => unknown)];

function recorder(answers: Answer[]) {
  const calls: Call[] = [];
  const send = async (url: RequestInfo | URL, init: RequestInit = {}) => {
    const call: Call = { url: String(url), method: init.method ?? 'GET', headers: (init.headers ?? {}) as Record<string, string>, body: init.body ? JSON.parse(init.body as string) : undefined };
    calls.push(call);
    const answer = answers.filter(([pattern]) => `${call.method} ${call.url}`.includes(pattern)).sort(([a], [b]) => b.length - a.length)[0];
    if (!answer) {
      return new Response('missing', { status: 404 });
    }

    const body = typeof answer[1] === 'function' ? (answer[1] as (call: Call) => unknown)(call) : answer[1];
    if (body instanceof Response) {
      return body;
    }

    return body instanceof Uint8Array ? new Response(body as BodyInit) : Response.json(body);
  };

  return { calls, send };
}

const fixed = (token: string) => ({ current: async () => token, renew: async () => token });
const APP = { clientId: 'abc', secret: 'shh' };
const NOW = 1_000_000;

test('the authorize URL asks for no scope and comes back to the callback', () => {
  const url = new URL(authorizeUrl({ clientId: 'abc', state: 's1', redirect: 'http://localhost:4710/auth/github/callback' }));

  assert.equal(url.origin + url.pathname, 'https://github.com/login/oauth/authorize');
  assert.equal(url.searchParams.get('client_id'), 'abc');
  assert.equal(url.searchParams.has('scope'), false);
  assert.equal(url.searchParams.get('state'), 's1');
  assert.equal(url.searchParams.get('redirect_uri'), 'http://localhost:4710/auth/github/callback');
});

test('the install URL points at the app installation page', () => {
  assert.equal(installUrlOf('feega-cloud'), 'https://github.com/apps/feega-cloud/installations/new');
});

test('the code is exchanged for an expiring grant with the client secret', async () => {
  const { calls, send } = recorder([['POST https://github.com/login/oauth/access_token', { access_token: 'ghu_1', expires_in: 28800, refresh_token: 'ghr_1', refresh_token_expires_in: 15897600 }]]);

  assert.deepEqual(await grantOf({ ...APP, code: 'c1', send, now: () => NOW }), { token: 'ghu_1', expiresAt: NOW + 28800000, refreshToken: 'ghr_1', refreshExpiresAt: NOW + 15897600000 });
  assert.deepEqual(calls[0].body, { client_id: 'abc', client_secret: 'shh', code: 'c1' });
  assert.equal(calls[0].headers.accept, 'application/json');
});

test('a refused code is an error, not a token', async () => {
  const { send } = recorder([['access_token', { error: 'bad_verification_code' }]]);

  await assert.rejects(grantOf({ ...APP, code: 'c1', send }), /bad_verification_code/);
});

test('a token close to expiry is refreshed before use and the new grant is kept', async () => {
  const { calls, send } = recorder([['access_token', { access_token: 'ghu_2', expires_in: 28800, refresh_token: 'ghr_2', refresh_token_expires_in: 100 }]]);
  const kept: Grant[] = [];
  const grant = { token: 'ghu_1', expiresAt: NOW + 1000, refreshToken: 'ghr_1', refreshExpiresAt: NOW + 99999999 };
  const keeper = keeperOf({ grant, app: APP, send, now: () => NOW, onRenew: (g) => { kept.push(g); } });

  assert.equal(await keeper.current(), 'ghu_2');
  assert.deepEqual(calls[0].body, { client_id: 'abc', client_secret: 'shh', grant_type: 'refresh_token', refresh_token: 'ghr_1' });
  assert.equal(kept[0].refreshToken, 'ghr_2');
  assert.equal(await keeper.current(), 'ghu_2');
  assert.equal(calls.length, 1);
});

test('the new token is not handed out before the new grant is written', async () => {
  const { send } = recorder([['access_token', { access_token: 'ghu_2', expires_in: 28800, refresh_token: 'ghr_2', refresh_token_expires_in: 100 }]]);
  const order: string[] = [];
  const grant = { token: 'ghu_1', expiresAt: NOW + 1000, refreshToken: 'ghr_1', refreshExpiresAt: NOW + 99999999 };
  const slowWrite = async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    order.push('written');
  };
  const keeper = keeperOf({ grant, app: APP, send, now: () => NOW, onRenew: slowWrite });

  await keeper.current();
  order.push('token handed out');

  assert.deepEqual(order, ['written', 'token handed out']);
});

test('a fresh token is used as is', async () => {
  const { calls, send } = recorder([]);
  const grant = { token: 'ghu_1', expiresAt: NOW + 3600000, refreshToken: 'ghr_1', refreshExpiresAt: NOW + 99999999 };

  assert.equal(await keeperOf({ grant, app: APP, send, now: () => NOW }).current(), 'ghu_1');
  assert.equal(calls.length, 0);
});

test('a 401 refreshes the token once and retries the call', async () => {
  const { calls, send } = recorder([
    ['access_token', { access_token: 'ghu_2', expires_in: 28800, refresh_token: 'ghr_2', refresh_token_expires_in: 100 }],
    ['/user', (call: Call) => (call.headers.authorization === 'Bearer ghu_2' ? { login: 'ada', avatar_url: 'a' } : new Response('', { status: 401 }))]
  ]);
  const grant = { token: 'ghu_1', expiresAt: NOW + 3600000, refreshToken: 'ghr_1', refreshExpiresAt: NOW + 99999999 };
  const keeper = keeperOf({ grant, app: APP, send, now: () => NOW });

  assert.deepEqual(await github(keeper, { send }).user(), { login: 'ada', avatar: 'a' });
  assert.equal(calls.filter((c) => c.url.includes('access_token')).length, 1);
});

test('the user is read with the token', async () => {
  const { calls, send } = recorder([['/user', { login: 'ada', avatar_url: 'https://a/ada.png' }]]);

  assert.deepEqual(await github(fixed('ghu_1'), { send }).user(), { login: 'ada', avatar: 'https://a/ada.png' });
  assert.equal(calls[0].headers.authorization, 'Bearer ghu_1');
});

test('repos come from every installation, all pages', async () => {
  const many = Array.from({ length: 100 }, (_, i) => ({ full_name: `org/r${i}`, private: false, default_branch: 'main' }));
  const { calls, send } = recorder([
    ['/user/installations?', { total_count: 2, installations: [{ id: 1 }, { id: 2 }] }],
    ['/user/installations/1/repositories?per_page=100&page=1', { total_count: 101, repositories: many }],
    ['/user/installations/1/repositories?per_page=100&page=2', { total_count: 101, repositories: [{ full_name: 'org/last', private: true, default_branch: 'dev', pushed_at: '2026-11-30T10:00:00Z' }] }],
    ['/user/installations/2/repositories?per_page=100&page=1', { total_count: 1, repositories: [{ full_name: 'ada/secret', private: true, default_branch: 'main', pushed_at: '2026-11-29T10:00:00Z' }] }]
  ]);

  const repos = await github(fixed('ghu_1'), { send }).repos();

  assert.equal(repos.length, 102);
  assert.deepEqual(repos.at(-2), { name: 'org/last', private: true, branch: 'dev', updated: '2026-11-30T10:00:00Z' });
  assert.deepEqual(repos.at(-1), { name: 'ada/secret', private: true, branch: 'main', updated: '2026-11-29T10:00:00Z' });
  assert.equal(calls.some((c) => c.url.includes('/user/installations/2/repositories?per_page=100&page=2')), false);
});

test('without installations there are no repos', async () => {
  const { send } = recorder([['/user/installations?', { total_count: 0, installations: [] }]]);

  assert.deepEqual(await github(fixed('ghu_1'), { send }).repos(), []);
});

test('a repo the app cannot reach is an access error with the install link', async () => {
  const refused = { message: 'Resource not accessible by integration' };
  const { send } = recorder([
    ['/repos/ada/secret/tarball/main', () => Response.json(refused, { status: 403 })],
    ['/repos/ada/other/commits/main', () => Response.json(refused, { status: 404 })]
  ]);
  const hub = github(fixed('ghu_1'), { send, installUrl: 'https://github.com/apps/feega/installations/new' });

  const tarball = await hub.tarball('ada/secret', 'main').catch((e) => e);
  assert.ok(tarball instanceof AccessError);
  assert.equal(tarball.installUrl, 'https://github.com/apps/feega/installations/new');
  assert.match(tarball.message, /Give Feega access/);
  assert.ok((await hub.headOf('ada/other', 'main').catch((e) => e)) instanceof AccessError);
});

test('the branches of a repo are read by name', async () => {
  const { calls, send } = recorder([['/repos/ada/secret/branches', [{ name: 'main' }, { name: 'dev' }]]]);

  assert.deepEqual(await github(fixed('ghu_1'), { send }).branches('ada/secret'), ['main', 'dev']);
  assert.match(calls[0].url, /per_page=100/);
});

test('a private tarball is streamed through the API with the token, never buffered', async () => {
  const { calls, send } = recorder([['/repos/ada/secret/tarball/main', new Uint8Array([1, 2, 3])]]);
  const stream = await github(fixed('gho_1'), { send }).tarball('ada/secret', 'main');

  assert.ok(stream instanceof ReadableStream);
  assert.deepEqual([...new Uint8Array(await new Response(stream).arrayBuffer())], [1, 2, 3]);
  assert.equal(calls[0].headers.authorization, 'Bearer gho_1');
});

test('a pull request commits the changed files on a feega branch from the base commit', async () => {
  const { calls, send } = recorder([
    ['GET https://api.github.com/repos/ada/site', { default_branch: 'main' }],
    ['GET https://api.github.com/repos/ada/site/git/commits/c0', { tree: { sha: 't0' } }],
    ['POST https://api.github.com/repos/ada/site/git/blobs', (call: Call) => ({ sha: `blob-${call.body.content}` })],
    ['POST https://api.github.com/repos/ada/site/git/trees', { sha: 't1' }],
    ['POST https://api.github.com/repos/ada/site/git/commits', { sha: 'c1' }],
    ['POST https://api.github.com/repos/ada/site/git/refs', { ref: 'refs/heads/feega/abc123' }],
    ['POST https://api.github.com/repos/ada/site/pulls', { html_url: 'https://github.com/ada/site/pull/7' }]
  ]);

  const url = await github(fixed('gho_1'), { send }).pullRequest({ repo: 'ada/site', ref: '', commit: 'c0', id: 'abc123', files: { 'src/App.jsx': 'new', 'old.css': null }, title: 'Edit with Feega', body: 'diff' });

  assert.equal(url, 'https://github.com/ada/site/pull/7');
  const body = (path: string) => calls.find((c) => c.method === 'POST' && c.url.endsWith(path))?.body;
  assert.deepEqual(body('/git/trees'), {
    base_tree: 't0',
    tree: [
      { path: 'src/App.jsx', mode: '100644', type: 'blob', sha: 'blob-new' },
      { path: 'old.css', mode: '100644', type: 'blob', sha: null }
    ]
  });
  assert.deepEqual(body('/git/commits'), { message: 'Edit with Feega', tree: 't1', parents: ['c0'] });
  assert.deepEqual(body('/git/refs'), { ref: 'refs/heads/feega/abc123', sha: 'c1' });
  assert.deepEqual(body('/pulls'), { title: 'Edit with Feega', head: 'feega/abc123', base: 'main', body: 'diff' });
});

const PR_FILES = { a: 'b' };
const OPEN_PULL = { number: 7, html_url: 'https://github.com/ada/site/pull/7', base: { ref: 'main' }, mergeable: true, mergeable_state: 'clean' };

function retrying(refs: () => Response, pulls: () => Response) {
  return recorder([
    ['GET https://api.github.com/repos/ada/site/git/commits/c0', { tree: { sha: 't0' } }],
    ['GET https://api.github.com/repos/ada/site/pulls?state=open', () => pulls()],
    ['GET https://api.github.com/repos/ada/site/pulls/7', OPEN_PULL],
    ['GET https://api.github.com/repos/ada/site', { default_branch: 'main' }],
    ['/git/blobs', { sha: 'b' }],
    ['/git/trees', { sha: 't' }],
    ['/git/commits', { sha: 'c' }],
    ['POST https://api.github.com/repos/ada/site/git/refs', () => refs()],
    ['POST https://api.github.com/repos/ada/site/pulls', { html_url: 'https://github.com/ada/site/pull/8' }]
  ]);
}

const EXISTS = () => Response.json({ message: 'Reference already exists' }, { status: 422 });
const NO_PULLS = () => Response.json([]);
const retry = (send: typeof fetch) => github(fixed('gho_1'), { send }).pullRequest({ repo: 'ada/site', ref: 'main', commit: 'c0', id: 'abc123', files: PR_FILES, title: 't', body: '' });

test('a retry finds its own branch and returns the pull request already open', async () => {
  const { send } = retrying(EXISTS, () => Response.json([{ number: 7 }]));

  assert.equal(await retry(send), 'https://github.com/ada/site/pull/7');
});

test('a retry finds its own branch and opens the pull request that was missing', async () => {
  const { send } = retrying(EXISTS, NO_PULLS);

  assert.equal(await retry(send), 'https://github.com/ada/site/pull/8');
});

test('a refused branch that is not ours still fails', async () => {
  const { send } = retrying(() => Response.json({ message: 'Resource not accessible' }, { status: 422 }), NO_PULLS);

  await assert.rejects(retry(send), /422/);
});

test('all pages of branches are read', async () => {
  const names = (from: number, count: number) => Array.from({ length: count }, (_, i) => ({ name: `b${from + i}` }));
  const { send } = recorder([['/branches?per_page=100&page=1', names(0, 100)], ['/branches?per_page=100&page=2', names(100, 3)]]);

  assert.equal((await github(fixed('gho_1'), { send }).branches('ada/site')).length, 103);
});

test('a refusal carries what GitHub said about the branch', async () => {
  const { send } = recorder([['PATCH', () => Response.json({ message: 'Update is not a fast forward' }, { status: 422 })], ['/git/commits/', { tree: { sha: 't' } }], ['/git/blobs', { sha: 'b' }], ['/git/trees', { sha: 't' }], ['/git/commits', { sha: 'c' }]]);

  await assert.rejects(github(fixed('gho_1'), { send }).commitFiles({ repo: 'ada/site', branch: 'main', parent: 'p', files: PR_FILES, message: 'm' }), (error: GitHubStatus) => error.refusal === GithubRefusal.Moved);
});

test('without a known base commit the head of the base branch is used', async () => {
  const { calls, send } = recorder([
    ['GET https://api.github.com/repos/ada/site/commits/dev', { sha: 'c9' }],
    ['GET https://api.github.com/repos/ada/site/git/commits/c9', { tree: { sha: 't9' } }],
    ['GET https://api.github.com/repos/ada/site', { default_branch: 'main' }],
    ['/git/blobs', { sha: 'b' }],
    ['/git/trees', { sha: 't' }],
    ['/git/commits', { sha: 'c' }],
    ['/git/refs', {}],
    ['/pulls', { html_url: 'u' }]
  ]);

  await github(fixed('gho_1'), { send }).pullRequest({ repo: 'ada/site', ref: 'dev', commit: null, id: 'x', files: { a: 'b' }, title: 't', body: '' });

  assert.deepEqual(calls.find((c) => c.url.endsWith('/pulls'))?.body.base, 'dev');
  assert.deepEqual(calls.find((c) => c.method === 'POST' && c.url.endsWith('/git/commits'))?.body.parents, ['c9']);
});

test('a GitHub error names the call that failed', async () => {
  const { send } = recorder([]);

  await assert.rejects(github(fixed('gho_1'), { send }).user(), /GET \/user: 404/);
});

const READABILITY: [string, () => Response, Readability][] = [
  ['a readable repo', () => Response.json({ full_name: 'ada/site' }), Readability.Readable],
  ['404', () => new Response('{}', { status: 404 }), Readability.Unreadable],
  ['403', () => new Response('{}', { status: 403 }), Readability.Unreadable],
  ['500', () => new Response('{}', { status: 500 }), Readability.Unavailable],
  ['429', () => new Response('{}', { status: 429 }), Readability.Unavailable],
  ['403 with the rate limit spent', () => new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0' } }), Readability.Unavailable]
];

for (const [name, answer, readability] of READABILITY) {
  test(`canRead: ${name} is ${readability}`, async () => {
    const { send } = recorder([['GET https://api.github.com/repos/ada/site', answer]]);

    assert.equal(await github(fixed('t'), { send }).canRead('ada/site'), readability);
  });
}

test('canRead: a network error is unavailable', async () => {
  const send = async () => {
    throw new TypeError('fetch failed');
  };

  assert.equal(await github(fixed('t'), { send }).canRead('ada/site'), Readability.Unavailable);
});

test('the account is the GitHub user id with the ids of the installations the user can reach', async () => {
  const { send } = recorder([
    ['/user/installations?', { total_count: 2, installations: [{ id: 7 }, { id: 9 }] }],
    ['/user', { id: 42, login: 'ada', avatar_url: 'a' }]
  ]);

  assert.deepEqual(await github(fixed('ghu_1'), { send }).account(), { githubUserId: 42, login: 'ada', avatar: 'a', installationIds: [7, 9] });
});

test('createRepo makes a private auto-initialised repo in the user account', async () => {
  const { calls, send } = recorder([['POST https://api.github.com/user/repos', Response.json({ full_name: 'ada/shop', default_branch: 'main' }, { status: 201 })]]);

  const made = await github(fixed('gho_1'), { send }).createRepo('shop');

  assert.deepEqual(made, { repo: 'ada/shop', branch: 'main' });
  assert.deepEqual(calls[0].body, { name: 'shop', private: true, auto_init: true });
});

const REPO_REFUSALS: [string, Response, RepoRefusal][] = [
  ['a taken name', new Response('{}', { status: 422 }), RepoRefusal.NameTaken],
  ['an app without the permission', new Response('{"message":"Resource not accessible by integration"}', { status: 403 }), RepoRefusal.NoPermission],
  ['a token that cannot create repos', new Response('{"message":"Resource not accessible by integration"}', { status: 404 }), RepoRefusal.NoPermission]
];

for (const [name, response, refusal] of REPO_REFUSALS) {
  test(`createRepo: ${name} is ${refusal}`, async () => {
    const { send } = recorder([['POST https://api.github.com/user/repos', response.clone()]]);

    await assert.rejects(github(fixed('t'), { send }).createRepo('shop'), (error) => error instanceof RepoRefused && error.refusal === refusal);
  });
}

const PULL = { number: 7, html_url: 'https://github.com/ada/shop/pull/7', base: { ref: 'main' } };

test('pullOf reads the open pull request of a branch with its mergeable state', async () => {
  const { calls, send } = recorder([
    ['GET https://api.github.com/repos/ada/shop/pulls?state=open&head=ada%3Afeat', [{ number: 7 }]],
    ['GET https://api.github.com/repos/ada/shop/pulls/7', { ...PULL, mergeable: false, mergeable_state: 'dirty' }]
  ]);

  assert.deepEqual(await github(fixed('t'), { send }).pullOf('ada/shop', 'feat'), { number: 7, url: PULL.html_url, base: 'main', mergeable: false, state: 'dirty' });
  assert.equal(calls[0].headers.authorization, 'Bearer t');
});

test('pullOf keeps a mergeable state that has not been computed yet as null', async () => {
  const { send } = recorder([
    ['pulls?state=open', [{ number: 7 }]],
    ['pulls/7', { ...PULL, mergeable: null, mergeable_state: 'unknown' }]
  ]);

  assert.deepEqual(await github(fixed('t'), { send }).pullOf('ada/shop', 'feat'), { number: 7, url: PULL.html_url, base: 'main', mergeable: null, state: 'unknown' });
});

test('pullOf is null for a branch with no open pull request', async () => {
  const { calls, send } = recorder([['pulls?state=open', []]]);

  assert.equal(await github(fixed('t'), { send }).pullOf('ada/shop', 'feat'), null);
  assert.equal(calls.length, 1);
});

test('startHistory replaces the auto commit with one root commit', async () => {
  const { calls, send } = recorder([
    ['POST https://api.github.com/repos/ada/shop/git/blobs', (call: { body: { content: string } }) => ({ sha: `blob-${call.body.content}` })],
    ['POST https://api.github.com/repos/ada/shop/git/trees', { sha: 't1' }],
    ['POST https://api.github.com/repos/ada/shop/git/commits', { sha: 'c1' }],
    ['PATCH https://api.github.com/repos/ada/shop/git/refs/heads/main', {}]
  ]);

  await github(fixed('gho_1'), { send }).startHistory({ repo: 'ada/shop', branch: 'main', files: { 'a.txt': 'x' }, message: 'Initial commit' });

  const body = (path: string) => calls.find((c) => c.url.endsWith(path))?.body;
  assert.deepEqual(body('/git/trees'), { tree: [{ path: 'a.txt', mode: '100644', type: 'blob', sha: 'blob-x' }] });
  assert.deepEqual(body('/git/commits'), { message: 'Initial commit', tree: 't1', parents: [] });
  assert.deepEqual(body('/git/refs/heads/main'), { sha: 'c1', force: true });
});

test('installation pages are the html_url GitHub returns, so an org installation points at its org', async () => {
  const { send } = recorder([['/user/installations?', { total_count: 2, installations: [{ id: 7, account: { login: 'ada' }, html_url: 'https://github.com/settings/installations/7' }, { id: 9, account: { login: 'acme' }, html_url: 'https://github.com/organizations/acme/settings/installations/9' }] }]]);

  assert.deepEqual(await github(fixed('ghu_1'), { send }).installationPages(), [
    { id: 7, url: 'https://github.com/settings/installations/7', owner: 'ada' },
    { id: 9, url: 'https://github.com/organizations/acme/settings/installations/9', owner: 'acme' }
  ]);
});

test('write installations carry the contents permission, the repository selection and a suspension', async () => {
  const { send } = recorder([['/user/installations?', { total_count: 3, installations: [
    { id: 7, account: { login: 'ada' }, html_url: 'u7', permissions: { contents: 'write' }, repository_selection: 'all' },
    { id: 9, account: { login: 'acme' }, html_url: 'u9', permissions: { contents: 'read' }, repository_selection: 'selected', suspended_at: '2026-12-01T00:00:00Z' },
    { id: 11, account: { login: 'zed' }, html_url: 'u11', permissions: {}, repository_selection: 'all' }
  ] }]]);

  assert.deepEqual(await github(fixed('ghu_1'), { send }).writeInstallations(), [
    { id: 7, owner: 'ada', url: 'u7', contentsWrite: true, selection: 'all', suspended: false },
    { id: 9, owner: 'acme', url: 'u9', contentsWrite: false, selection: 'selected', suspended: true },
    { id: 11, owner: 'zed', url: 'u11', contentsWrite: false, selection: 'all', suspended: false }
  ]);
});

test('the repositories of an installation are their full names', async () => {
  const { send } = recorder([['/user/installations/9/repositories?', { total_count: 1, repositories: [{ full_name: 'acme/site' }] }]]);

  assert.deepEqual(await github(fixed('ghu_1'), { send }).installationRepos(9), ['acme/site']);
});

test('the id of an account that owns a repository is read from its public profile', async () => {
  const { send } = recorder([['/users/acme', { id: 55 }]]);

  assert.equal(await github(fixed('ghu_1'), { send }).ownerId('acme'), 55);
});

test('an unknown account has no id', async () => {
  const { send } = recorder([['/users/ghost', new Response('{}', { status: 404 })]]);

  assert.equal(await github(fixed('ghu_1'), { send }).ownerId('ghost'), null);
});
