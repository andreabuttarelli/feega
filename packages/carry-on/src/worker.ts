import { getPriority } from 'node:os';
import { gitAt } from './git';
import { payloadOf } from './payload';
import type { Held } from './secrets';
import { snapshotOf, type Skipped } from './snapshot';
import type { SnapshotBody } from './wire';

export type WorkerAsk = { cwd: string; base: string | null; project: string; place: string; previousTree: string | null };

export type WorkerAnswer = { tree: string; changed: boolean; held: Held[]; skipped: Skipped[]; body: SnapshotBody | null; priority: number };

export async function work({ cwd, base, project, place, previousTree }: WorkerAsk): Promise<WorkerAnswer> {
  const git = gitAt(cwd);
  const snap = await snapshotOf(git, { previousTree });
  const body = snap.changed && base ? await payloadOf(git, { project, place, base, tree: snap.tree }) : null;

  return { tree: snap.tree, changed: snap.changed, held: snap.held, skipped: snap.skipped, body, priority: getPriority() };
}
