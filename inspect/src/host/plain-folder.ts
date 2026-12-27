import { access, mkdir, rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { PlanRefusal, runPlan } from '@feega/dev-run/run-plan';
import { BOARDS_DIR } from '../../../packages/boards/src/model';
import { factsOf } from './dev-server';
import { blockerAt } from './diagnosis';
import { diskFolder } from './disk-tree';
import { staticFolderOf } from './static-dev';

const ANYWHERE = { host: '127.0.0.1', port: 0 };
const NOT_A_SERVER = new Set(['test']);

export async function isPlainFolder(dir: string): Promise<boolean> {
  const planned = runPlan(await factsOf(dir), null, ANYWHERE);
  if (planned.ok) {
    return false;
  }

  const nothingToRun = planned.refusal === PlanRefusal.NoScript && (planned.scripts ?? []).every((script) => NOT_A_SERVER.has(script));
  if (planned.refusal !== PlanRefusal.NoPackage && !nothingToRun) {
    return false;
  }

  return (await staticFolderOf(dir)) === null && (await blockerAt(diskFolder(dir))) === null;
}

const exists = (path: string) => access(path).then(() => true, () => false);

export async function bringBoards(from: string, to: string): Promise<void> {
  const boards = join(from, BOARDS_DIR);
  const target = join(to, BOARDS_DIR);
  if (from === to || !(await exists(boards)) || (await exists(target))) {
    return;
  }

  await mkdir(dirname(target), { recursive: true });
  await rename(boards, target);
}
