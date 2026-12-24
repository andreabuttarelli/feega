import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { BaseEntry } from '../collect';
import type { GithubSave } from '../github-write';
import type { Entry } from '../save-out';
import { Visibility } from '../visibility';

const AUTHOR = { GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 'test@example.com', GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 'test@example.com' };
const NO_SHA = '0'.repeat(40);
const TRUNK = 'main';
const MAX_BYTES = 100_000_000;

export type GitHub = GithubSave & Required<Pick<GithubSave, 'matchingRefs' | 'commitInfo' | 'readBlob'>> & {
  dir: string;
  push: (files: Record<string, string | Buffer | null>, message?: string) => string;
  show: (commit: string, path: string) => Buffer | null;
  paths: (commit: string) => string[];
  head: (ref?: string) => string;
  branches: () => string[];
  fail: { baseEntries: boolean };
  discard: () => void;
};

export function gitGithub(): GitHub {
  const dir = mkdtempSync(join(tmpdir(), 'feega-git-github-'));
  const git = (args: string[], input?: Buffer | string, env: Record<string, string> = {}): Buffer =>
    execFileSync('git', args, { cwd: dir, input, env: { ...process.env, ...AUTHOR, ...env }, maxBuffer: MAX_BYTES, stdio: ['pipe', 'pipe', 'pipe'] });
  const text = (args: string[], input?: Buffer | string, env?: Record<string, string>): string => git(args, input, env).toString().trim();

  git(['init', '-q', '-b', TRUNK]);

  const refused = async (): Promise<never> => {
    throw new Error('not used by the tests');
  };

  const entriesOf = (commit: string): BaseEntry[] =>
    git(['ls-tree', '-r', '-z', commit])
      .toString()
      .split('\0')
      .filter(Boolean)
      .map((line) => ({ meta: line.split('\t')[0].split(' '), path: line.split('\t').slice(1).join('\t') }))
      .filter(({ meta }) => meta[1] === 'blob')
      .map(({ meta, path }) => ({ mode: meta[0], sha: meta[2], path }));

  const fail = { baseEntries: false };

  const api: GithubSave & Required<Pick<GithubSave, 'matchingRefs' | 'commitInfo' | 'readBlob'>> = {
    baseEntries: async (_repo, commit) => {
      if (fail.baseEntries) {
        throw new Error('GitHub is down');
      }

      return entriesOf(commit);
    },
    blob: async (_repo, base64) => text(['hash-object', '-w', '--stdin'], Buffer.from(base64, 'base64')),
    baseTree: async (_repo, commit) => text(['rev-parse', `${commit}^{tree}`]),
    tree: async (_repo, base, entries: Entry[]) => {
      const index = join(dir, '.git', 'tmp-index');
      const env = { GIT_INDEX_FILE: index };
      git(['read-tree', base], undefined, env);
      const lines = entries.map((entry) => (entry.sha === null ? `0 ${NO_SHA}\t${entry.path}` : `${entry.mode} ${entry.sha}\t${entry.path}`)).join('\n');
      git(['update-index', '--index-info'], `${lines}\n`, env);
      const tree = text(['write-tree'], undefined, env);
      rmSync(index, { force: true });

      return tree;
    },
    commit: async (_repo, made) => text(['commit-tree', made.tree, '-p', made.parent, '-m', made.message]),
    moveRef: async (_repo, ref, sha) => void git(['update-ref', ref, sha]),
    matchingRefs: async (_repo, prefix) =>
      text(['for-each-ref', '--format=%(refname) %(objectname)', `${prefix}*`])
        .split('\n')
        .filter(Boolean)
        .map((line) => ({ ref: line.split(' ')[0], sha: line.split(' ')[1] })),
    readBlob: async (_repo, sha) => git(['cat-file', 'blob', sha]).toString('base64'),
    commitInfo: async (_repo, sha) => {
      const [seconds, parent] = text(['log', '-1', '--format=%ct %P', sha]).split(' ');

      return { atMs: Number(seconds) * 1000, parent: parent || null };
    },
    defaultBranch: async () => TRUNK,
    visibility: async () => Visibility.Private,
    createRef: async (_repo, branch, sha) => void git(['update-ref', `refs/heads/${branch}`, sha]),
    updateRef: async (_repo, branch, sha) => void git(['update-ref', `refs/heads/${branch}`, sha]),
    isMerged: refused,
    deleteRef: refused,
    findPull: refused,
    openPull: refused
  };

  const tip = (): string | null => {
    try {
      return text(['rev-parse', TRUNK]);
    } catch {
      return null;
    }
  };

  return {
    ...api,
    dir,
    fail,
    discard: () => rmSync(dir, { recursive: true, force: true }),
    branches: () => text(['for-each-ref', '--format=%(refname:short)', 'refs/heads']).split('\n'),
    head: (ref = TRUNK) => text(['rev-parse', ref]),
    show: (commit, path) => {
      try {
        return git(['show', `${commit}:${path}`]);
      } catch {
        return null;
      }
    },
    paths: (commit) => entriesOf(commit).map((entry) => entry.path).sort(),
    push: (files, message = 'work') => {
      for (const [path, content] of Object.entries(files)) {
        const file = join(dir, path);
        if (content === null) {
          rmSync(file, { force: true });
          continue;
        }
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, content);
      }
      git(['add', '-A']);
      git(['commit', '-q', '-m', message, ...(tip() ? [] : ['--allow-empty'])]);

      return text(['rev-parse', 'HEAD']);
    }
  };
}
