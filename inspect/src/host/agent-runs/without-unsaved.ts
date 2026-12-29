import { join } from 'node:path';
import type { Runner } from '../git-runner';
import { UNSAVED_REFS, unsavedRefOf, withIndex } from './unsaved-base';

export type Clean = { ok: true; commit: string } | { ok: false; reason: string };

const REMOTE = 'origin';
const PATCH = ['diff-tree', '-r', '-p', '--binary', '--full-index', '--no-renames', '--no-ext-diff', '--no-textconv', '--src-prefix=a/', '--dst-prefix=b/'];
const EMAIL = 'noreply@feega.app';
const IDENTITY = { GIT_AUTHOR_NAME: 'Feega', GIT_AUTHOR_EMAIL: EMAIL, GIT_COMMITTER_NAME: 'Feega', GIT_COMMITTER_EMAIL: EMAIL };
const HOLDS_MORE = 'This branch was rewritten or holds the unsaved work of another copy, so it stays on this computer.';
const CHANGED_ONLINE = 'Somebody else changed this branch online. Bring their work in first.';

export async function withoutUnsaved(git: Runner, home: string, branch: string): Promise<Clean> {
  const tip = await git.text(home, ['rev-parse', `refs/heads/${branch}`]);
  const found = await git.run(home, ['rev-parse', '-q', '--verify', unsavedRefOf(branch)]);
  if (found.code !== 0) {
    return { ok: true, commit: tip };
  }

  const mark = found.out.toString('utf8').trim();
  const pushed = await git.run(home, ['rev-parse', '-q', '--verify', `refs/remotes/${REMOTE}/${branch}`]);
  const parent = pushed.code === 0 ? pushed.out.toString('utf8').trim() : await git.text(home, ['rev-parse', `${mark}^`]);
  if (pushed.code === 0 && (await git.text(home, ['show', '-s', '--format=%ce', parent])) !== EMAIL) {
    return { ok: false, reason: CHANGED_ONLINE };
  }

  const inside = async (older: string, newer: string) => (await git.run(home, ['merge-base', '--is-ancestor', older, newer])).code === 0;
  const marks = (await git.text(home, ['for-each-ref', '--merged', tip, '--format=%(objectname)', UNSAVED_REFS])).split('\n');
  if (!(await inside(mark, tip)) || marks.some((each) => each !== mark)) {
    return { ok: false, reason: HOLDS_MORE };
  }

  const taken = (await git.text(home, ['rev-list', '--first-parent', '--merges', '--format=%P', '--no-commit-header', `${mark}..${tip}`])).split('\n').filter(Boolean).flatMap((row) => row.split(' ').slice(1));
  const merged: string[] = [];
  for (const each of taken) {
    if (await inside(mark, each)) {
      return { ok: false, reason: HOLDS_MORE };
    }
    if (!(await inside(each, parent))) {
      merged.push(each);
    }
  }

  const changedIn = async (from: string, to: string) => (await git.must(home, ['diff-tree', '-r', '-z', '--name-only', '--no-renames', from, to])).out.toString('utf8').split('\0').filter(Boolean);

  return withIndex(async (index, dir) => {
    const env = { GIT_INDEX_FILE: index };
    const patch = join(dir, 'agent.patch');
    await git.must(home, [...PATCH, `--output=${patch}`, mark, tip]);
    await git.must(home, ['read-tree', `${mark}^`], env);
    const applied = await git.run(home, ['apply', '--cached', '--whitespace=nowarn', '--allow-empty', patch], env);
    if (applied.code !== 0) {
      const unsaved = new Set(await changedIn(`${mark}^`, mark));
      const both = (await changedIn(mark, tip)).filter((path) => unsaved.has(path));

      return { ok: false, reason: `This work needs changes that are not committed yet: ${both.join(', ')}. Commit them first.` };
    }

    const tree = (await git.must(home, ['write-tree'], env)).out.toString('utf8').trim();
    if (merged.length === 0 && tree === (await git.text(home, ['rev-parse', `${parent}^{tree}`]))) {
      return { ok: true, commit: parent };
    }

    const message = await git.text(home, ['show', '-s', '--format=%B', tip]);

    return { ok: true, commit: (await git.must(home, ['commit-tree', tree, '-p', parent, ...merged.flatMap((each) => ['-p', each]), '-m', message], IDENTITY)).out.toString('utf8').trim() };
  });
}
