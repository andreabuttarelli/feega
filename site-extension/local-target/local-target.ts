import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { REFUSAL_COPY, type Edit } from '@feega/site-text/apply';
import { MAX_FILES, MAX_FILE_BYTES, isTextBearing } from '@feega/site-text/kinds';
import { commitEdits, snapshotOf, type RepoPort } from '@feega/site-text/service';
import { github } from '$lib/server/cloud-vm/github';
import { readSources, targetOf, writeEdits } from '$lib/server/site-edit/handlers';
import { HandoffCheck, openHandoff, sealHandoff } from '$lib/server/cli-handoff';

const run = promisify(execFile);
const OK = 200;
const BAD = 400;
const NOT_FOUND = 404;
const AUTHOR = ['-c', 'user.name=Feega local target', '-c', 'user.email=local@feega.invalid'];
const HANDOFF_SECRET = 'local-handoff-secret';
const SESSION_SECONDS = 3600;
const CALLBACK = '/cli/callback';
const EXCHANGE = '/api/v1/cli/exchange';
const PAIRINGS = '/api/v1/site-edit/pairings';
const FORBIDDEN = 403;
const SOURCES_PATH = '/api/v1/site-edit/sources';
const COMMIT_PATH = '/api/v1/site-edit/commit';
const HEADERS = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

const args = new Map(process.argv.slice(2).map((arg) => arg.replace(/^--/, '').split('=') as [string, string]));
const root = args.get('repo') ?? '';
const githubToken = args.has('github') ? process.env.GH_TOKEN : undefined;
const hub = githubToken ? github({ current: async () => githubToken, renew: async () => githubToken }) : null;
const port = Number(args.get('port'));
const pushing = args.has('push');
const pairings = new Map<string, { repo: string; branch: string }>();
const claims = Buffer.from(JSON.stringify({ sub: 'local-user', email: 'ada@local.test' })).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);

const git = async (...params: string[]) => (await run('git', ['-C', root, ...params], { maxBuffer: 64 * 1024 * 1024 })).stdout.trim();

const repoPort: RepoPort = {
  head: () => git('rev-parse', 'HEAD'),
  async files() {
    const paths = (await git('ls-files')).split('\n').filter(isTextBearing).slice(0, MAX_FILES);
    const read = await Promise.all(paths.map(async (path) => ({ path, text: await readFile(join(root, path), 'utf8').catch(() => '') })));

    return read.filter(({ text }) => text && text.length <= MAX_FILE_BYTES);
  },
  async commit(files, message) {
    await Promise.all(files.map(({ path, text }) => writeFile(join(root, path), text)));
    await git('add', ...files.map(({ path }) => path));
    await git(...AUTHOR, 'commit', '-m', message);
    if (pushing) {
      await git('push', 'origin', 'HEAD');
    }

    return git('rev-parse', 'HEAD');
  }
};

const body = (request: import('node:http').IncomingMessage): Promise<Record<string, any>> =>
  new Promise((resolve) => {
    let raw = '';
    request.on('data', (chunk) => (raw += chunk));
    request.on('end', () => resolve(JSON.parse(raw || '{}')));
  });

const isPaired = (origin: unknown, repo: unknown, branch: unknown) => {
  const pairing = pairings.get(String(origin));

  return Boolean(pairing && pairing.repo === repo && pairing.branch === branch);
};

createServer(async (request, response) => {
  const url = new URL(request.url!, 'http://local');
  const path = url.pathname;
  const reply = (status: number, value: unknown) => response.writeHead(status, HEADERS).end(JSON.stringify(value));
  if (request.method === 'OPTIONS') {
    return reply(OK, {});
  }
  if (path === CALLBACK) {
    const state = url.searchParams.get('cli_state')!;
    const session = { access_token: `h.${claims}.s`, refresh_token: 'r', expires_at: now() + SESSION_SECONDS };
    const code = await sealHandoff({ session, state, secret: HANDOFF_SECRET, now: now() });
    const id = state.split('.')[1];

    return response.writeHead(302, { location: `https://${id}.chromiumapp.org/callback?${new URLSearchParams({ code, state })}` }).end();
  }
  if (path === EXCHANGE) {
    const { code, verifier } = await body(request);
    const verdict = await openHandoff({ code, verifier, secret: HANDOFF_SECRET, now: now() });

    return verdict.check === HandoffCheck.Valid ? reply(OK, { ...verdict.session, state: verdict.state }) : reply(BAD, { error: verdict.check });
  }
  if (path === PAIRINGS && request.method === 'PUT') {
    const { origin, repo, branch } = await body(request);
    pairings.set(origin, { repo, branch });

    return reply(OK, { ok: true });
  }
  if (path === PAIRINGS) {
    return reply(OK, { ok: true, pairings: [...pairings].map(([origin, pairing]) => ({ origin, ...pairing })) });
  }
  if (path === SOURCES_PATH) {
    const paired = isPaired(url.searchParams.get('origin'), url.searchParams.get('repo'), url.searchParams.get('branch'));

    const target = targetOf(url.searchParams.get('repo'), url.searchParams.get('branch'));
    if (paired && hub && target) {
      const answer = await readSources(hub, target);

      return reply(answer.status, answer.body);
    }

    return paired ? reply(OK, { ok: true, ...(await snapshotOf(repoPort)) }) : reply(FORBIDDEN, { ok: false, paired: false, error: 'This site is not paired with that repository' });
  }
  if (path === COMMIT_PATH && request.method === 'POST') {
    const { edits, origin, repo, branch } = await body(request);
    if (!isPaired(origin, repo, branch)) {
      return reply(FORBIDDEN, { ok: false, paired: false, error: 'This site is not paired with that repository' });
    }
    const real = targetOf(repo, branch);
    if (hub && real) {
      const answer = await writeEdits(hub, real, (edits ?? []) as Edit[]);

      return reply(answer.status, answer.body);
    }
    const out = await commitEdits(repoPort, (edits ?? []) as Edit[]);

    return reply(out.ok ? OK : BAD, out.ok ? out : { ...out, error: REFUSAL_COPY[out.refusal] });
  }

  return reply(NOT_FOUND, { ok: false, error: 'not found' });
}).listen(port, '127.0.0.1', () => console.log(`local target on http://127.0.0.1:${port} for ${root}`));
