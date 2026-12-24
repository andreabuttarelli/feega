import type { Runner } from '../git-runner';
import { ToView, type ChangeEntryRow, type ChangeRow, type CheckpointRow, type ViewMessage } from '../../messages';
import type { Step } from '../file-edits';
import { joinChanges, type Entry, type Source } from './join';
import { clashing, undoOne } from './undo-one';
import { Who, plainTitle } from './titles';
import type { TurnWords } from './turn-title';
import { PAUSE_MS, pauseDue } from './policy';
import { toDrop } from './prune';
import { retitle, type Ask } from './retitle';
import { Lang } from './titles';
import { Reason, changedFiles, goBack, hasGit, listCheckpoints, makeCheckpoint, safely, type Checkpoint, type Words } from './snapshot';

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
  enabled?: () => boolean;
  changes?: () => ChangeRow[];
  stepOf?: (id: number) => Step | null;
  turnWords?: (at: number) => TurnWords | null;
};

const sourceOf = (row: ChangeRow): Source => ({ change: row, who: row.agent ? Who.Feego : Who.You });

const rowOf = (one: Checkpoint, files: number): CheckpointRow => ({ ref: one.ref, title: one.title, line: one.line, reason: one.reason, at: one.at, pages: [], files });

export function checkpointHost(deps: CheckpointDeps) {
  const now = deps.now ?? Date.now;
  let lastChangeAt: number | null = null;
  let lastCheckpointAt: number | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const enabled = () => deps.enabled?.() ?? true;
  const changedSinceLast = () => lastChangeAt !== null && (lastCheckpointAt === null || lastChangeAt > lastCheckpointAt);

  const wordsFor = (reason: Reason) => async (tree: string, previous: string | null): Promise<Words> => {
    const files = await changedFiles(deps.git, deps.root(), previous, tree);
    const item = { id: 'checkpoint', diff: files.join('\n').slice(0, DIFF_STAT_CHARS), pages: [], files };
    const said = await retitle([item], deps.ask ?? null, { allowed: deps.canAsk?.() ?? false, speaks: deps.speaks?.() ?? '', lang: deps.lang?.() });

    return { title: said.checkpoint.title, line: said.checkpoint.line, reason };
  };

  async function prune() {
    const drop = toDrop(await listCheckpoints(deps.git, deps.root()), now());
    for (const one of drop) {
      await deps.git.run(deps.root(), safely(['update-ref', '-d', one.ref]));
    }
  }

  const given = new Map<string, TurnWords>();

  type Shown = { entry: Entry; words: TurnWords | null };

  const entriesNow = (): Shown[] => {
    const rows = deps.changes?.() ?? [];
    const lang = deps.lang?.() ?? Lang.En;

    return joinChanges(rows.map(sourceOf), lang).map((entry) => ({ entry, words: given.get(entry.id) ?? (entry.who === Who.Feego ? (deps.turnWords?.(entry.at) ?? null) : null) }));
  };

  const entryRow = ({ entry, words }: Shown): ChangeEntryRow => ({
    id: entry.id,
    title: words?.title ?? entry.title ?? plainTitle(entry.pages, entry.files, deps.lang?.()),
    line: words?.line || null,
    who: entry.who,
    pages: entry.pages,
    files: entry.files,
    at: entry.at,
    undo: true,
    shotIds: (deps.changes?.() ?? []).filter((row) => entry.ids.includes(row.id) && row.shots).map((row) => row.id)
  });

  async function retitleLeft() {
    const left = entriesNow().filter(({ entry, words }) => entry.title === null && !words);
    const said = await retitle(left.map(({ entry }) => ({ id: entry.id, diff: entry.kind, pages: entry.pages, files: entry.files })), deps.ask ?? null, { allowed: deps.canAsk?.() ?? false, speaks: deps.speaks?.() ?? '', lang: deps.lang?.() });
    for (const [id, words] of Object.entries(said)) {
      given.set(id, words);
      await deps.post({ kind: ToView.TitleUpdated, id, title: words.title, line: words.line || null });
    }
  }

  async function undoChange(id: string) {
    const entry = entriesNow().find((one) => one.entry.id === id)?.entry;
    const found = (entry?.ids ?? []).map((one) => deps.stepOf?.(one) ?? null);
    if (!enabled() || !entry || found.some((one) => one === null)) {
      await deps.post({ kind: ToView.ChangeUndone, id, ok: false, text: 'That change is gone.' });
      return;
    }
    const wanted = (found as Step[]).reverse();
    for (const step of wanted) {
      if (await clashing(step)) {
        await deps.post({ kind: ToView.ChangeUndone, id, ok: false, text: 'A later change touched the same place, so this one cannot be undone alone. Undo the later one first, or go back to a checkpoint.' });
        return;
      }
    }
    for (const step of wanted) {
      await undoOne(step);
    }
    await deps.post({ kind: ToView.ChangeUndone, id, ok: true, text: 'Undone.' });
  }

  async function list() {
    if (!enabled()) {
      return;
    }
    const root = deps.root();
    if (!(await hasGit(deps.git, root))) {
      await deps.post({ kind: ToView.Checkpoints, checkpoints: [], entries: entriesNow().map(entryRow), possible: false, say: NO_GIT_SAY });
      return;
    }
    const all = await listCheckpoints(deps.git, root);
    await deps.post({ kind: ToView.Checkpoints, checkpoints: all.map((one) => rowOf(one, 0)), entries: [], possible: true, say: null });
  }

  async function make(reason: Reason): Promise<Checkpoint | null> {
    if (!enabled()) {
      return null;
    }
    if (reason !== Reason.ByHand && reason !== Reason.GoingBack && (deps.agentWriting() || !changedSinceLast())) {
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
      await retitleLeft();
    }

    return made.created ? made.checkpoint : null;
  }

  async function back(ref: string) {
    if (!enabled()) {
      return;
    }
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

  const changed = () => void (enabled() && (lastChangeAt = now()));

  function watch(every = PAUSE_MS / 10) {
    timer ??= setInterval(() => {
      pauseDue({ lastChangeAt, lastCheckpointAt, now: now(), agentWriting: deps.agentWriting() }) && void make(Reason.Pause);
    }, every);
  }

  async function close() {
    timer && clearInterval(timer);
    timer = null;
    await make(Reason.Closing);
  }

  return { list, make, back, changed, watch, close, undoChange };
}
