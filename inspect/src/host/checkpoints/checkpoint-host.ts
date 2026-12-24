import type { Runner } from '../git-runner';
import { ToView, type CheckpointRow, type ViewMessage } from '../../messages';
import { PAUSE_MS, pauseDue } from './policy';
import { toDrop } from './prune';
import { retitle, type Ask } from './retitle';
import { Lang } from './titles';
import { Reason, changedFiles, goBack, hasGit, listCheckpoints, makeCheckpoint, type Checkpoint, type Words } from './snapshot';

const NO_GIT_SAY = 'This folder has no git, so checkpoints are not available. You can still undo each change one by one.';
const NOTHING_TO_GO_BACK_TO = 'That checkpoint is gone.';
const DIFF_STAT_CHARS = 600;

export type CheckpointDeps = {
  root: () => string;
  git: Runner;
  post: (message: ViewMessage) => void | Promise<unknown>;
  agentWriting: () => boolean;
  ask?: Ask | null;
  canAsk?: () => boolean;
  speaks?: () => string;
  lang?: () => Lang;
  now?: () => number;
};

const rowOf = (one: Checkpoint, files: number): CheckpointRow => ({ ref: one.ref, title: one.title, line: one.line, reason: one.reason, at: one.at, pages: [], files });

export function checkpointHost(deps: CheckpointDeps) {
  const now = deps.now ?? Date.now;
  let lastChangeAt: number | null = null;
  let lastCheckpointAt: number | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const wordsFor = (reason: Reason) => async (tree: string, previous: string | null): Promise<Words> => {
    const files = await changedFiles(deps.git, deps.root(), previous, tree);
    const item = { id: 'checkpoint', diff: files.join('\n').slice(0, DIFF_STAT_CHARS), pages: [], files };
    const said = await retitle([item], deps.ask ?? null, { allowed: deps.canAsk?.() ?? false, speaks: deps.speaks?.() ?? '', lang: deps.lang?.() });

    return { title: said.checkpoint.title, line: said.checkpoint.line, reason };
  };

  async function prune() {
    const drop = toDrop(await listCheckpoints(deps.git, deps.root()), now());
    for (const one of drop) {
      await deps.git.run(deps.root(), ['update-ref', '-d', one.ref]);
    }
  }

  async function list() {
    const root = deps.root();
    if (!(await hasGit(deps.git, root))) {
      await deps.post({ kind: ToView.Checkpoints, checkpoints: [], entries: [], possible: false, say: NO_GIT_SAY });
      return;
    }
    const all = await listCheckpoints(deps.git, root);
    await deps.post({ kind: ToView.Checkpoints, checkpoints: all.map((one) => rowOf(one, 0)), entries: [], possible: true, say: null });
  }

  async function make(reason: Reason): Promise<Checkpoint | null> {
    if (reason !== Reason.ByHand && reason !== Reason.GoingBack && deps.agentWriting()) {
      return null;
    }
    const made = await makeCheckpoint(deps.git, deps.root(), wordsFor(reason));
    if (!made) {
      return null;
    }
    lastCheckpointAt = now();
    if (made.created) {
      await prune();
      await list();
    }

    return made.created ? made.checkpoint : null;
  }

  async function back(ref: string) {
    const target = (await listCheckpoints(deps.git, deps.root())).find((one) => one.ref === ref);
    if (!target) {
      await deps.post({ kind: ToView.CheckpointBack, ok: false, text: NOTHING_TO_GO_BACK_TO, undo: null });
      return;
    }
    const done = await goBack(deps.git, deps.root(), target);
    lastCheckpointAt = now();
    await deps.post({ kind: ToView.CheckpointBack, ok: done !== null, text: done ? `Back to ${target.title}. You can undo this.` : NO_GIT_SAY, undo: done?.undo.ref ?? null });
    await list();
  }

  const changed = () => void (lastChangeAt = now());

  function watch(every = PAUSE_MS / 10) {
    timer ??= setInterval(() => {
      pauseDue({ lastChangeAt, lastCheckpointAt, now: now(), agentWriting: deps.agentWriting() }) && void make(Reason.Pause);
    }, every);
  }

  async function close() {
    timer && clearInterval(timer);
    timer = null;
    lastChangeAt !== null && (await make(Reason.Closing));
  }

  return { list, make, back, changed, watch, close };
}
