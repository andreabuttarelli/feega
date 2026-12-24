import { Output, type Git } from './git';
import type { SnapshotBody, WireFile } from './wire';

export type PayloadAsk = { project: string; place: string; base: string; tree: string };

const NUL = '\0';
const RAW_CHANGE = /^:(\d+) (\d+) [0-9a-f]+ ([0-9a-f]+) (\w)/;
const DELETED = 'D';
const GITLINK_MODE = '160000';
const SYMLINK_MODE = '120000';
const NOT_SENT_MODES = [GITLINK_MODE, SYMLINK_MODE];

export async function githubBase(git: Git, remoteBranch: string): Promise<string | null> {
  try {
    return (await git(['merge-base', 'HEAD', `refs/remotes/origin/${remoteBranch}`])).trim() || null;
  } catch {
    return null;
  }
}

async function fileOf(git: Git, change: RegExpMatchArray, path: string): Promise<WireFile | null> {
  const [, oldMode, newMode, sha, status] = change;
  if (status === DELETED) {
    return NOT_SENT_MODES.includes(oldMode) ? null : { path, deleted: true };
  }
  if (NOT_SENT_MODES.includes(newMode)) {
    return null;
  }

  return { path, mode: newMode, base64: await git(['cat-file', 'blob', sha], { output: Output.Base64 }) };
}

export async function payloadOf(git: Git, { project, place, base, tree }: PayloadAsk): Promise<SnapshotBody> {
  const tokens = (await git(['diff-tree', '-r', '--raw', '-z', '--no-renames', '--no-abbrev', base, tree])).split(NUL);
  const files: WireFile[] = [];

  for (let at = 0; at + 1 < tokens.length; at += 2) {
    const change = tokens[at].match(RAW_CHANGE);
    const file = change ? await fileOf(git, change, tokens[at + 1]) : null;
    if (file) {
      files.push(file);
    }
  }

  return { project, place, base, files };
}
