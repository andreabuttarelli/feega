import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Applied } from '../page-variants';
import type { Proposal, ProposedFile } from './proposal';

const ALLOWED = /^\.feega\/views\/[A-Za-z0-9][\w-]*(\.functions)?\.(json|ts|mjs|js)$/;

const GOAL_ALLOWED = /^\.feega\/(goals\.json|routines\/[a-z0-9][a-z0-9_-]*\.json)$/;

const REFUSED = (path: string) => `A data proposal can only write view files in .feega/views, not ${path}`;

const CHANGED = (path: string) => `${path} changed since this was proposed. Discard it and ask again.`;

export const hashOfFile = (text: string | null): string | null => (text === null ? null : createHash('sha1').update(text).digest('hex'));

const held = async (root: string, file: ProposedFile, replaces: boolean): Promise<boolean> => {
  if (replaces) {
    return true;
  }
  const current = await readFile(join(root, file.path), 'utf8').catch(() => null);

  return file.base === undefined ? current === null || current === file.content : hashOfFile(current) === file.base;
};

export async function applyDataProposal(root: string, { data }: Proposal): Promise<Applied> {
  const files = data?.files ?? [];
  const refused = files.find((file) => !ALLOWED.test(file.path) && !(data?.goal && GOAL_ALLOWED.test(file.path)));
  if (refused) {
    return { ok: false, reason: REFUSED(refused.path) };
  }
  const fits = await Promise.all(files.map((file) => held(root, file, Boolean(data?.goal && GOAL_ALLOWED.test(file.path)))));

  const moved = files.find((_, i) => !fits[i]);
  if (moved) {
    return { ok: false, reason: CHANGED(moved.path) };
  }

  for (const file of files) {
    await mkdir(dirname(join(root, file.path)), { recursive: true });
    await writeFile(join(root, file.path), file.content);
  }

  return { ok: true };
}
