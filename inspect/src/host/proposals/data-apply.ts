import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Applied } from '../page-variants';
import type { Proposal } from './proposal';

const ALLOWED = /^\.feega\/views\/[A-Za-z0-9][\w-]*(\.functions)?\.(json|ts|mjs|js)$/;

const REFUSED = (path: string) => `A data proposal can only write view files in .feega/views, not ${path}`;

export async function applyDataProposal(root: string, { data }: Proposal): Promise<Applied> {
  const files = data?.files ?? [];
  const refused = files.find((file) => !ALLOWED.test(file.path));
  if (refused) {
    return { ok: false, reason: REFUSED(refused.path) };
  }

  for (const file of files) {
    await mkdir(dirname(join(root, file.path)), { recursive: true });
    await writeFile(join(root, file.path), file.content);
  }

  return { ok: true };
}
