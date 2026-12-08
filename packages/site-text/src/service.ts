import { applyEdits, type Edit, type Refusal } from './apply';
import type { Source } from './match';

export interface RepoPort {
  head(): Promise<string>;
  files(): Promise<Source[]>;
  commit(files: Source[], message: string, parent: string): Promise<string>;
}

export type Snapshot = { head: string; files: Source[] };

export type Committed = { ok: true; sha: string; changed: string[] } | { ok: false; refusal: Refusal; edit: Edit };

export const COMMIT_TRAILER = 'Edited-with: Feega site extension';
const SUBJECT = 'Edit site text';

export async function snapshotOf(port: RepoPort): Promise<Snapshot> {
  const head = await port.head();

  return { head, files: await port.files() };
}

const messageOf = (edits: Edit[]) => [SUBJECT, '', ...edits.map(({ file, before, after }) => `- ${file}: "${before}" -> "${after}"`), '', COMMIT_TRAILER].join('\n');

export async function commitEdits(port: RepoPort, edits: Edit[]): Promise<Committed> {
  const { head, files } = await snapshotOf(port);
  const applied = applyEdits(files, edits);
  if (!applied.ok) {
    return applied;
  }
  const sha = await port.commit(applied.files, messageOf(edits), head);

  return { ok: true, sha, changed: applied.files.map(({ path }) => path) };
}
