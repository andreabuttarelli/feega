import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gitAt, type Git } from '../git';

const AUTHOR = { GIT_AUTHOR_NAME: 'Person', GIT_AUTHOR_EMAIL: 'person@example.com', GIT_COMMITTER_NAME: 'Person', GIT_COMMITTER_EMAIL: 'person@example.com' };

export type RealRepo = {
  dir: string;
  git: Git;
  sync: (args: string[]) => string;
  write: (path: string, text: string | Buffer) => void;
  remove: (path: string) => void;
  commit: (message: string) => string;
  discard: () => void;
};

export function realRepo(files: Record<string, string> = {}): RealRepo {
  const dir = mkdtempSync(join(tmpdir(), 'feega-carry-'));
  const sync = (args: string[]) => execFileSync('git', args, { cwd: dir, env: { ...process.env, ...AUTHOR }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const write = (path: string, text: string | Buffer) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };

  sync(['init', '-q', '-b', 'main']);
  sync(['config', 'gc.auto', '0']);
  Object.entries(files).forEach(([path, text]) => write(path, text));
  if (Object.keys(files).length > 0) {
    sync(['add', '-A']);
    sync(['commit', '-q', '-m', 'Initial']);
  }

  return {
    dir,
    git: gitAt(dir),
    sync,
    write,
    remove: (path) => rmSync(join(dir, path), { recursive: true, force: true }),
    commit: (message) => {
      sync(['add', '-A']);
      sync(['commit', '-q', '-m', message]);

      return sync(['rev-parse', 'HEAD']).trim();
    },
    discard: () => rmSync(dir, { recursive: true, force: true, maxRetries: 3 })
  };
}
