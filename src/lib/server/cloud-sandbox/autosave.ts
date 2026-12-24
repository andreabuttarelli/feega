import { APP_DIR, NOT_FETCHED, filesGuard } from './bootstrap';
import { Few, collectChanges, type Run } from './collect';
import type { Clash } from './clash';
import { copyOut, type CopyStore } from './copy';
import type { GithubSave } from './github-write';
import { AUTOSAVE_REF_PREFIX, GithubRefused, SaveOutcome, errorCodeOf, logRefused, notSavedBy, type Change, type Entry } from './save-out';
import { pathspecExcludes } from '../../../../packages/carry-on/src/project-paths';
import { holdBack, type Held } from '../../../../packages/carry-on/src/secrets';
import { WipPlace, visibilityOf, wipPlaceOf, type Visibility } from './visibility';

export const QUIET_MS = 60_000;
export const MAX_GAP_MS = 300_000;
export const TICK_MS = 60_000;
export const BACKOFF_BASE_MS = 30_000;
export const BACKOFF_MAX_MS = 600_000;
export const FAILURES_BEFORE_WARNING = 3;

const COMMIT_MESSAGE = 'Feega autosave [skip ci]';
const NEVER = 0;
const TOO_BIG_ERROR = 'too-big';
const SLUG_MAX = 40;

export enum Verdict {
  Idle = 'idle',
  Wait = 'wait',
  Save = 'save'
}

export enum Urgency {
  Quiet = 'quiet',
  Now = 'now'
}

export type Autosave = {
  seenTree: string | null;
  changedAtMs: number;
  dirtySinceMs: number | null;
  savedTree: string | null;
  savedAtMs: number;
  failures: number;
  retryAtMs: number;
};

export type SavedWork = {
  orgId: string;
  baseSha: string;
  autosave: Autosave;
  ref: string;
  lastSha: string | null;
  held: Held[];
  clashes?: Clash[];
  lastError: string | null;
  visible?: { branch: string; sha: string; pullUrl: string | null } | null;
  wip?: WipPlace | null;
  copy?: { path: string; expiresAtMs: number; downloadedAtMs?: number | null; mailedAtMs?: number | null; warnedAtMs?: number | null } | null;
  alertedAtMs?: number | null;
  aside?: { path: string; atMs: number } | null;
  fewMeantAt?: string | null;
};

export const fewOf = (saved: SavedWork | null, baseSha: string): Few => (saved?.fewMeantAt === baseSha ? Few.Meant : Few.Doubted);

export type SavedStore = {
  get: (projectId: string) => Promise<SavedWork | null>;
  put: (projectId: string, saved: SavedWork) => Promise<void>;
  list: () => Promise<{ projectId: string; repo: string; saved: SavedWork }[]>;
};

export type TickContext = {
  run: Run;
  gh: GithubSave;
  store: SavedStore;
  busy: Set<string>;
  nowMs: number;
  urgency?: Urgency;
  copies?: CopyStore;
  wip?: (visibility: Visibility) => WipPlace;
  project: { id: string; orgId: string; repo: string; baseSha: string; name: string };
};

export const freshAutosave = (savedTree: string | null, nowMs: number): Autosave => ({ seenTree: savedTree, changedAtMs: nowMs, dirtySinceMs: null, savedTree, savedAtMs: savedTree === null ? NEVER : nowMs, failures: 0, retryAtMs: 0 });

export function observe(state: Autosave, tree: string, nowMs: number, urgency: Urgency = Urgency.Quiet): { state: Autosave; verdict: Verdict } {
  if (tree === state.savedTree) {
    return { state: { ...state, seenTree: tree, dirtySinceMs: null }, verdict: Verdict.Idle };
  }

  const moved = tree !== state.seenTree;
  const next: Autosave = { ...state, seenTree: tree, changedAtMs: moved ? nowMs : state.changedAtMs, dirtySinceMs: state.dirtySinceMs ?? nowMs };
  if (nowMs < next.retryAtMs) {
    return { state: next, verdict: Verdict.Wait };
  }

  const quiet = urgency === Urgency.Now || nowMs - next.changedAtMs >= QUIET_MS;
  const overdue = nowMs - (next.dirtySinceMs ?? nowMs) >= MAX_GAP_MS;

  return { state: next, verdict: quiet || overdue ? Verdict.Save : Verdict.Wait };
}

const saved = (state: Autosave, tree: string, nowMs: number): Autosave => ({ ...state, savedTree: tree, savedAtMs: nowMs, dirtySinceMs: null, failures: 0, retryAtMs: 0 });

const failed = (state: Autosave, nowMs: number): Autosave => ({ ...state, failures: state.failures + 1, retryAtMs: nowMs + Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** state.failures) });

const treeScript = (): string => [`${filesGuard()} || { echo ${NOT_FETCHED}; exit 0; }`, `cd ${APP_DIR}`, `git add -A -- . ${pathspecExcludes()} > /dev/null 2>&1 || true`, 'git write-tree'].join('\n');

const slugOf = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, SLUG_MAX) || 'work';

export const emptySaved = (orgId: string, baseSha: string, nowMs: number): SavedWork => ({ orgId, baseSha, autosave: freshAutosave(null, nowMs), ref: '', lastSha: null, held: [], lastError: null });

export const resumeShaOf = (saved: SavedWork | null, fallback: string): string => saved?.lastSha ?? fallback;

export function memorySaved(): SavedStore {
  const held = new Map<string, SavedWork>();

  return { get: async (id) => held.get(id) ?? null, put: async (id, value) => void held.set(id, value), list: async () => [] };
}

const stillClashing = (previous: SavedWork | null, sent: Change[]): Clash[] => (previous?.clashes ?? []).filter((clash) => clash.copy !== null && sent.some((change) => change.path === clash.copy));

export const autosaveRefOf = (project: { id: string; name: string }): string => `${AUTOSAVE_REF_PREFIX}${slugOf(project.name)}-${project.id.slice(0, 8)}`;

async function write(ctx: TickContext, state: Autosave, tree: string, previous: SavedWork | null): Promise<SavedWork> {
  const { gh, project, run, nowMs } = ctx;
  const ref = previous?.ref || autosaveRefOf(project);
  const { changes, tooBig, missing } = await collectChanges(run, await gh.baseEntries(project.repo, project.baseSha), fewOf(previous, project.baseSha));
  if (missing) {
    throw new Error(SaveOutcome.FilesMissing);
  }
  if (tooBig.length > 0) {
    throw new Error(`too big: ${tooBig.map((file) => file.path).join(', ')}`);
  }

  const { sent, held } = holdBack(changes);
  const entries: Entry[] = await Promise.all(sent.map(async (change): Promise<Entry> => ('deleted' in change ? { path: change.path, mode: '100644', type: 'blob', sha: null } : { path: change.path, mode: change.mode, type: 'blob', sha: await gh.blob(project.repo, change.base64) })));
  const treeSha = await gh.tree(project.repo, await gh.baseTree(project.repo, project.baseSha), entries);
  const sha = await gh.commit(project.repo, { message: COMMIT_MESSAGE, tree: treeSha, parent: project.baseSha });
  await gh.moveRef(project.repo, ref, sha);

  return { orgId: project.orgId, baseSha: project.baseSha, autosave: saved(state, tree, nowMs), ref, lastSha: sha, held, clashes: stillClashing(previous, sent), lastError: null, wip: WipPlace.GithubRef, visible: previous?.visible ?? null, copy: previous?.copy ?? null, alertedAtMs: previous?.alertedAtMs ?? null, aside: previous?.aside ?? null, fewMeantAt: previous?.fewMeantAt ?? null };
}

async function writePrivate(ctx: TickContext, state: Autosave, tree: string, base: SavedWork): Promise<SavedWork> {
  const { copies, project, run, nowMs } = ctx;
  if (!copies) {
    throw new Error('no private copy store');
  }

  const made = await copyOut({ run, store: copies, orgId: project.orgId, projectId: project.id, nowMs, delta: { gh: ctx.gh, repo: project.repo, baseSha: project.baseSha, few: fewOf(base, project.baseSha) } });
  if (!made.ok) {
    throw new Error(made.missing ? SaveOutcome.FilesMissing : made.tooBig ? TOO_BIG_ERROR : made.message);
  }
  if (base.copy) {
    await copies.remove(base.copy.path).catch(() => undefined);
  }

  return { ...base, baseSha: project.baseSha, autosave: saved(state, tree, nowMs), copy: { path: made.path, expiresAtMs: made.expiresAtMs }, wip: WipPlace.PrivateCopy, lastError: null };
}

async function untouched({ gh, project, run }: TickContext, previous: SavedWork | null): Promise<boolean> {
  if (previous?.lastSha || previous?.copy) {
    return false;
  }

  const { changes, tooBig, missing } = await collectChanges(run, await gh.baseEntries(project.repo, project.baseSha));

  return changes.length === 0 && tooBig.length === 0 && !missing;
}

async function placeOf(ctx: TickContext): Promise<WipPlace> {
  return (ctx.wip ?? wipPlaceOf)(await visibilityOf(ctx.gh, ctx.project.repo));
}

function errorOf(project: TickContext['project'], error: unknown): string {
  if (!(error instanceof GithubRefused)) {
    return error instanceof Error ? error.message : 'save failed';
  }

  const code = errorCodeOf(notSavedBy(error)) as string;
  logRefused(project, code);

  return code;
}

export async function autosaveTick(ctx: TickContext): Promise<Verdict> {
  const { project, store, busy, nowMs, run } = ctx;
  if (busy.has(project.id)) {
    return Verdict.Wait;
  }

  busy.add(project.id);
  try {
    const tree = (await run(treeScript())).trim();
    if (tree === NOT_FETCHED) {
      return Verdict.Wait;
    }
    if (tree === '') {
      throw new Error('the machine gave no file tree');
    }

    const previous = await store.get(project.id);
    const { state, verdict } = observe(previous?.autosave ?? freshAutosave(null, nowMs), tree, nowMs, ctx.urgency);
    const base: SavedWork = previous ?? { orgId: project.orgId, baseSha: project.baseSha, autosave: state, ref: '', lastSha: null, held: [], lastError: null };
    if (verdict !== Verdict.Save) {
      await store.put(project.id, { ...base, baseSha: project.baseSha, autosave: state });

      return verdict;
    }

    try {
      if (await untouched(ctx, previous)) {
        await store.put(project.id, { ...base, baseSha: project.baseSha, autosave: { ...saved(state, tree, nowMs), savedAtMs: state.savedAtMs }, lastError: null });

        return Verdict.Idle;
      }

      await store.put(project.id, (await placeOf(ctx)) === WipPlace.PrivateCopy ? await writePrivate(ctx, state, tree, base) : await write(ctx, state, tree, previous));
    } catch (error) {
      await store.put(project.id, { ...base, autosave: failed(state, nowMs), lastError: errorOf(project, error) });
    }

    return Verdict.Save;
  } finally {
    busy.delete(project.id);
  }
}
