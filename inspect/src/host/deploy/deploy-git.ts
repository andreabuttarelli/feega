import { execFile } from 'node:child_process';

function git(root: string, args: string[]): Promise<string | null> {
  return new Promise((resolve) => execFile('git', args, { cwd: root }, (error, out) => resolve(error ? null : out.trim() || null)));
}

export const headOf = (root: string) => git(root, ['rev-parse', 'HEAD']);

export const authorOf = (root: string) => git(root, ['config', 'user.name']);

export async function commitsSince(root: string, commit: string | null): Promise<number | null> {
  if (!commit) {
    return null;
  }
  const count = await git(root, ['rev-list', '--count', `${commit}..HEAD`]);

  return count === null ? null : Number(count);
}
