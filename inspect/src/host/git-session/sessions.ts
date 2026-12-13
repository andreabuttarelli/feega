import { createHash, randomBytes } from 'node:crypto';
import type { Content, FileWrite, SessionRepo } from './repo';
import { LeftReason, SessionState, type ApplyResult, type Left, type SessionView } from './view';

export { LeftReason, SessionState };

export enum Kind {
  Edit = 'edit',
  Undo = 'undo',
  Redo = 'redo',
  Discard = 'discard'
}

export type Touch = { path: string; before: Content; after: Content };

export type Recorded = { kind: Kind; label: string; files: Touch[] };

export type Tracked = { baselineAt: string | null; dirty: boolean; baseline: string; current: string };

export type Saved = { id: string; ref: string; tip: string | null; applied: boolean; changes: number; log: string[]; files: Record<string, Tracked> };

export type DiscardPlan = { restore: Touch[]; left: Left[] };

export type SessionsDeps = {
  repo: SessionRepo;
  warn: (text: string) => unknown;
  save?: (saved: Saved) => unknown;
  restored?: Saved;
  now?: () => Date;
};

const REF_ROOT = 'refs/feega/sessions';
const ABSENT = 'absent';
const SHORT_SHA = 7;
const LOG_LIMIT = 50;
const NOT_GIT = 'This folder is not a git repository. Feega edits are not checkpointed: Undo and the Changes list are the only record.';
const NO_SESSION = 'There is no Feega session to apply.';
const NOTHING = 'Nothing to commit.';

const STATES: Record<SessionState, { label: string; apply: boolean; discard: boolean }> = {
  [SessionState.Off]: { label: 'No git', apply: false, discard: false },
  [SessionState.Idle]: { label: 'No edits yet', apply: false, discard: false },
  [SessionState.Active]: { label: 'On Feega session', apply: true, discard: true },
  [SessionState.Applied]: { label: 'Applied', apply: false, discard: false }
};

const KINDS: Record<Kind, { subject: (label: string) => string; delta: number }> = {
  [Kind.Edit]: { subject: (label) => `Feega: ${label}`, delta: 1 },
  [Kind.Undo]: { subject: (label) => `Undo: ${label}`, delta: -1 },
  [Kind.Redo]: { subject: (label) => `Redo: ${label}`, delta: 1 },
  [Kind.Discard]: { subject: () => 'Discard all', delta: 1 }
};

export const bytesOf = (text: string, encoding?: 'base64'): Content => (text === '' ? null : Buffer.from(text, encoding ?? 'utf8'));

const digestOf = (content: Content): string => (content === null || content.length === 0 ? ABSENT : createHash('sha256').update(content).digest('hex'));

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const dirtyWarning = (paths: string[]) => `${plural(paths.length, 'file')} you are editing ${paths.length === 1 ? 'has' : 'have'} uncommitted changes of your own: ${paths.join(', ')}. Feega keeps them out of Apply and restores them as they were on Discard.`;

const stamp = (when: Date) => when.toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);

export function sessions({ repo, warn, save, restored, now = () => new Date() }: SessionsDeps) {
  let session: Saved | null = restored ?? null;
  let checked = false;
  let notGitWarned = false;
  let turn: Promise<unknown> = Promise.resolve();

  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const next = turn.then(work, work);
    turn = next.catch(() => undefined);
    return next;
  };

  const settled = async () => {
    if (checked) {
      return;
    }

    checked = true;
    if (session?.tip && !(await repo.has(session.tip))) {
      session = null;
    }
  };

  const persist = () => session && save?.(session);

  const changed = (): [string, Tracked][] => Object.entries(session?.files ?? {}).filter(([, t]) => t.current !== t.baseline);

  async function started(head: string | null): Promise<Saved> {
    await settled();
    if (session && !session.applied) {
      return session;
    }

    const id = `${stamp(now())}-${randomBytes(2).toString('hex')}`;
    session = { id, ref: `${REF_ROOT}/${id}`, tip: head, applied: false, changes: 0, log: [], files: {} };

    return session;
  }

  async function recorded({ kind, label, files }: Recorded) {
    const state = await repo.state();
    if (!state) {
      notGitWarned || warn(NOT_GIT);
      notGitWarned = true;
      return;
    }

    const current = await started(state.head);
    const unseen = files.filter((f) => !current.files[f.path]);
    const skip = new Set(await repo.ignored(unseen.map((f) => f.path)));
    const kept = files.filter((f) => !skip.has(f.path));
    if (!kept.length) {
      return;
    }

    const dirty: Touch[] = [];
    for (const file of kept.filter((f) => !current.files[f.path])) {
      const at = current.tip ? await repo.committed(file.path, current.tip) : null;
      const unclean = digestOf(file.before) !== digestOf(at);
      current.files[file.path] = { baselineAt: current.tip, dirty: unclean, baseline: digestOf(file.before), current: digestOf(file.before) };
      unclean && dirty.push(file);
    }

    if (dirty.length) {
      const paths = dirty.map((f) => f.path);
      current.tip = await repo.checkpoint(current.ref, current.tip, dirty.map((f) => ({ path: f.path, content: f.before })), `Your uncommitted work before Feega: ${paths.join(', ')}`);
      paths.forEach((p) => (current.files[p].baselineAt = current.tip));
      warn(dirtyWarning(paths));
    }

    const subject = KINDS[kind].subject(label);
    current.tip = await repo.checkpoint(current.ref, current.tip, kept.map((f) => ({ path: f.path, content: f.after })), `${subject}\n\n${kept.map((f) => f.path).join('\n')}`);
    kept.forEach((f) => (current.files[f.path].current = digestOf(f.after)));
    current.changes = Math.max(0, current.changes + KINDS[kind].delta);
    current.log = [...current.log, subject].slice(-LOG_LIMIT);
    await persist();
  }

  async function record(entry: Recorded) {
    await inTurn(() => recorded(entry)).catch((error: Error) => warn(`Feega could not checkpoint this edit in git: ${error.message}`));
  }

  async function viewed(): Promise<SessionView> {
    const state = await repo.state();
    await settled();
    const kind = !state ? SessionState.Off : !session ? SessionState.Idle : session.applied ? SessionState.Applied : SessionState.Active;
    const files = changed();
    const row = STATES[kind];

    return {
      state: kind,
      label: row.label,
      branch: state?.branch ?? null,
      changes: session?.changes ?? 0,
      files: files.length,
      dirty: files.filter(([, t]) => t.dirty).map(([path]) => path),
      canApply: row.apply && files.length > 0,
      canDiscard: row.discard && files.length > 0
    };
  }

  async function applied(): Promise<ApplyResult> {
    await settled();
    const state = await repo.state();
    if (!state || !session || session.applied) {
      return { ok: false, reason: NO_SESSION };
    }

    const current = session;
    const left: Left[] = [];
    const include: FileWrite[] = [];
    const staged = new Set(await repo.staged(changed().map(([path]) => path)));
    for (const [path, tracked] of changed()) {
      const disk = await repo.working(path);
      const head = state.head ? await repo.committed(path, state.head) : null;
      const reason = tracked.dirty ? LeftReason.Dirty : digestOf(disk) !== tracked.current ? LeftReason.Changed : null;
      if (reason) {
        left.push({ path, reason });
        continue;
      }
      if (digestOf(head) === tracked.current) {
        continue;
      }
      if (digestOf(head) !== tracked.baseline) {
        left.push({ path, reason: LeftReason.Moved });
        continue;
      }
      if (staged.has(path)) {
        left.push({ path, reason: LeftReason.Staged });
        continue;
      }

      include.push({ path, content: disk });
    }

    const message = `Feega: ${plural(current.changes, 'change')} in ${plural(include.length, 'file')}\n\n${current.log.map((line) => `- ${line}`).join('\n')}`;
    const sha = include.length ? await repo.publish(include, message).catch((error: Error) => error) : null;
    if (sha instanceof Error) {
      return { ok: false, reason: sha.message };
    }

    current.tip = await repo.checkpoint(current.ref, current.tip, [], sha ? `Applied as ${sha.slice(0, SHORT_SHA)}` : `Applied: ${NOTHING}`);
    current.applied = true;
    await persist();

    return { ok: true, sha, committed: include.map((f) => f.path), left };
  }

  async function planned(): Promise<DiscardPlan> {
    await settled();
    const restore: Touch[] = [];
    const left: Left[] = [];
    for (const [path, tracked] of changed()) {
      const disk = await repo.working(path);
      if (digestOf(disk) !== tracked.current) {
        left.push({ path, reason: LeftReason.Changed });
        continue;
      }

      const baseline = tracked.baselineAt ? await repo.committed(path, tracked.baselineAt) : null;
      restore.push({ path, before: disk, after: baseline });
    }

    return { restore, left };
  }

  return {
    record,
    view: () => inTurn(viewed),
    apply: () => inTurn(applied),
    discardPlan: () => inTurn(planned)
  };
}

export type Sessions = ReturnType<typeof sessions>;
