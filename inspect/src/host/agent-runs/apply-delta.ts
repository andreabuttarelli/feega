import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Applied } from './runs';
import type { Delta } from './worktrees';

async function put(project: string, { path, after }: Delta) {
  const file = join(project, path);
  if (after === null) {
    await rm(file, { force: true });
    return;
  }

  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, after);
}

export async function applyDelta(project: string, changes: Delta[]): Promise<Applied> {
  try {
    for (const change of changes) {
      await put(project, change);
    }

    return { ok: true };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : String(error) };
  }
}
