import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Content, FileWrite, SessionRepo } from './repo';

const TIMEOUT_MS = 60_000;
const NOT_FOUND = 'ENOENT';
const FAILED = 1;
const PLAIN_FILE = '100644';
const NO_OBJECT = '0'.repeat(40);
const LITERAL = ':(literal)';
const NO_PROMPT_ENV = { GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' };
const FALLBACK_IDENTITY = { GIT_AUTHOR_NAME: 'Feega', GIT_AUTHOR_EMAIL: 'noreply@feega.app', GIT_COMMITTER_NAME: 'Feega', GIT_COMMITTER_EMAIL: 'noreply@feega.app' };

type Run = { code: number; out: Buffer; err: string };

type Options = { env?: NodeJS.ProcessEnv; input?: Buffer | string };

const lines = (run: Run) => run.out.toString('utf8').split('\n').filter(Boolean);

const nulSplit = (run: Run) => run.out.toString('utf8').split('\0').filter(Boolean);

const literal = (paths: string[]) => paths.map((p) => `${LITERAL}${p}`);

export function gitRepo(cwd: string, base: NodeJS.ProcessEnv = process.env): SessionRepo {
  const run = (args: string[], { env, input }: Options = {}): Promise<Run> =>
    new Promise((resolve) => {
      const child = spawn('git', args, { cwd, env: { ...base, ...NO_PROMPT_ENV, ...env }, stdio: ['pipe', 'pipe', 'pipe'], timeout: TIMEOUT_MS });
      const out: Buffer[] = [];
      let err = '';
      child.stdout.on('data', (chunk: Buffer) => out.push(chunk));
      child.stderr.on('data', (chunk) => (err += chunk));
      child.once('error', (error: NodeJS.ErrnoException) => resolve({ code: error.code === NOT_FOUND ? -1 : FAILED, out: Buffer.concat(out), err: err || error.message }));
      child.once('close', (code) => resolve({ code: code ?? FAILED, out: Buffer.concat(out), err }));
      child.stdin.on('error', () => undefined);
      child.stdin.end(input);
    });

  const must = async (args: string[], options?: Options): Promise<Run> => {
    const done = await run(args, options);
    if (done.code !== 0) {
      throw new Error(done.err.trim() || `git ${args[0]} failed`);
    }

    return done;
  };

  let prefixed: Promise<string> | null = null;
  const prefix = () => (prefixed ??= run(['rev-parse', '--show-prefix']).then((r) => r.out.toString('utf8').trim()));
  const inRepo = async (path: string) => `${await prefix()}${path}`;

  const identity = async () => ((await run(['var', 'GIT_COMMITTER_IDENT'])).code === 0 ? {} : FALLBACK_IDENTITY);

  async function withIndex<T>(work: (env: NodeJS.ProcessEnv) => Promise<T>): Promise<T> {
    const dir = await mkdtemp(join(tmpdir(), 'feega-index-'));
    try {
      return await work({ GIT_INDEX_FILE: join(dir, 'index'), ...(await identity()) });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  async function seeded(env: NodeJS.ProcessEnv, rev: string | null, files: FileWrite[]) {
    if (rev) {
      await must(['read-tree', rev], { env });
    }
    if (!files.length) {
      return;
    }

    const known = await run(['ls-files', '-s', '-z', '--', ...literal(await Promise.all(files.map((f) => inRepo(f.path))))], { env });
    const modes = new Map(nulSplit(known).map((row) => [row.split('\t')[1], row.split(' ')[0]]));
    const rows: string[] = [];
    for (const file of files) {
      const at = await inRepo(file.path);
      if (file.content === null) {
        rows.push(`0 ${NO_OBJECT}\t${at}`);
        continue;
      }

      const blob = (await must(['hash-object', '-w', '--stdin'], { env, input: file.content })).out.toString('utf8').trim();
      rows.push(`${modes.get(at) ?? PLAIN_FILE} ${blob}\t${at}`);
    }
    await must(['update-index', '--index-info'], { env, input: `${rows.join('\n')}\n` });
  }

  return {
    async state() {
      if ((await run(['rev-parse', '--is-inside-work-tree'])).code !== 0) {
        return null;
      }

      const branch = lines(await run(['symbolic-ref', '--short', '-q', 'HEAD']))[0] ?? null;
      const head = lines(await run(['rev-parse', '--verify', '-q', 'HEAD']))[0] ?? null;

      return { branch, head };
    },

    async committed(path, rev): Promise<Content> {
      const done = await run(['cat-file', 'blob', `${rev}:${await inRepo(path)}`]);

      return done.code === 0 ? done.out : null;
    },

    async working(path): Promise<Content> {
      return readFile(join(cwd, path)).catch(() => null);
    },

    async staged(paths) {
      if (!paths.length) {
        return [];
      }

      return nulSplit(await run(['diff', '--cached', '--name-only', '--relative', '-z', '--', ...literal(paths)]));
    },

    async ignored(paths) {
      if (!paths.length) {
        return [];
      }

      return nulSplit(await run(['check-ignore', '-z', '--stdin'], { input: paths.join('\0') }));
    },

    async has(rev) {
      return (await run(['cat-file', '-e', `${rev}^{commit}`])).code === 0;
    },

    checkpoint: (ref, parent, files, message) =>
      withIndex(async (env) => {
        await seeded(env, parent, files);
        const tree = (await must(['write-tree'], { env })).out.toString('utf8').trim();
        const sha = (await must(['commit-tree', tree, ...(parent ? ['-p', parent] : []), '-m', message], { env })).out.toString('utf8').trim();
        await must(['update-ref', ref, sha]);

        return sha;
      }),

    publish: (files, message) =>
      withIndex(async (env) => {
        const head = lines(await run(['rev-parse', '--verify', '-q', 'HEAD']))[0] ?? null;
        await seeded(env, head, files);
        await must(['commit', '-q', '-m', message], { env });
        const sha = lines(await must(['rev-parse', 'HEAD']))[0];
        await must(['reset', '-q', '--', ...literal(files.map((f) => f.path))]);

        return sha;
      })
  };
}
