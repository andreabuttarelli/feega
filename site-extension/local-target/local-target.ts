import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { REFUSAL_COPY, type Edit } from '@feega/site-text/apply';
import { MAX_FILES, MAX_FILE_BYTES, isTextBearing } from '@feega/site-text/kinds';
import { commitEdits, snapshotOf, type RepoPort } from '@feega/site-text/service';

const run = promisify(execFile);
const OK = 200;
const BAD = 400;
const NOT_FOUND = 404;
const AUTHOR = ['-c', 'user.name=Feega local target', '-c', 'user.email=local@feega.invalid'];
const SOURCES_PATH = '/api/v1/site-edit/sources';
const COMMIT_PATH = '/api/v1/site-edit/commit';
const HEADERS = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

const args = new Map(process.argv.slice(2).map((arg) => arg.replace(/^--/, '').split('=') as [string, string]));
const root = args.get('repo')!;
const port = Number(args.get('port'));
const pushing = args.has('push');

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

const body = (request: import('node:http').IncomingMessage): Promise<{ edits: Edit[] }> =>
  new Promise((resolve) => {
    let raw = '';
    request.on('data', (chunk) => (raw += chunk));
    request.on('end', () => resolve(JSON.parse(raw || '{}')));
  });

createServer(async (request, response) => {
  const path = new URL(request.url!, 'http://local').pathname;
  const reply = (status: number, value: unknown) => response.writeHead(status, HEADERS).end(JSON.stringify(value));
  if (request.method === 'OPTIONS') {
    return reply(OK, {});
  }
  if (path === SOURCES_PATH) {
    return reply(OK, { ok: true, ...(await snapshotOf(repoPort)) });
  }
  if (path === COMMIT_PATH && request.method === 'POST') {
    const { edits } = await body(request);
    const out = await commitEdits(repoPort, edits ?? []);

    return reply(out.ok ? OK : BAD, out.ok ? out : { ...out, error: REFUSAL_COPY[out.refusal] });
  }

  return reply(NOT_FOUND, { ok: false, error: 'not found' });
}).listen(port, '127.0.0.1', () => console.log(`local target on http://127.0.0.1:${port} for ${root}`));
