import { NOT_FETCHED, filesGuard } from './bootstrap';
import type { SandboxRow } from './ledger-db';
import { LEGACY_PLACE, pathsOf, type Place } from './places';
import { Few, collectChanges, heldBySize, type Run } from './collect';
import type { Clash } from './clash';
import { Adding, NOT_ADDED, addScript, copyOut, type CopyStore } from './copy';
import type { GithubSave } from './github-write';
import { AUTOSAVE_REF_PREFIX, GithubRefused, SaveOutcome, errorCodeOf, logRefused, notSavedBy, type Change, type Entry } from './save-out';
import { holdBack, type Held } from '../../../../packages/carry-on/src/secrets';
import { ClaimLost, changeAs, underClaim, type Claim } from './saved-claim';
import { WipPlace, visibilityOf, wipPlaceOf, type Visibility } from './visibility';
import { addingOf, isOwnRepo } from './own-files';

export const QUIET_MS = 60_000;
export const MAX_GAP_MS = 300_000;
export const TICK_MS = 60_000;
export const BACKOFF_BASE_MS = 30_000;
export const BACKOFF_MAX_MS = 600_000;
export const FAILURES_BEFORE_WARNING = 3;

const COMMIT_MESSAGE = 'Feega autosave [skip ci]';
const NEVER = 0;
const TOO_BIG_ERROR = 'too-big';
const NOT_ADDED_ERROR = 'Some files could not be read, so the latest changes are not saved.';
const SLUG_MAX = 40;

export enum Verdict {
  Idle = 'idle',
  Wait = 'wait',
  Save = 'save',
  Busy = 'busy'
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

export type WebEdits = Record<string, string | null>;

export type Saving = { row: SandboxRow; projectId: string; repo: string; place: Place; baseSha: string | null };

export type SaveTarget = SandboxRow | Saving;

export const savingOf = (target: SaveTarget): Saving => ('row' in target ? target : { row: target, projectId: target.projectId, repo: target.repo, baseSha: target.baseSha, place: LEGACY_PLACE });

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
  keptIdleAtMs?: number | null;
  cleanAtMs?: number | null;
  noticedAtMs?: number | null;
  taken?: string[];
  aside?: { path: string; atMs: number } | null;
  fewMeantAt?: string | null;
  claim?: Claim | null;
  web?: WebEdits | null;
};

export const fewOf = (saved: SavedWork | null, baseSha: string): Few => (saved?.fewMeantAt === baseSha ? Few.Meant : Few.Doubted);

export type SavedStore = {
  get: (projectId: string) => Promise<SavedWork | null>;
  put: (projectId: string, saved: SavedWork, seen?: SavedWork | null) => Promise<boolean | void>;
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
  claim?: Claim;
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

export const treeScript = (adding = Adding.Loose, place: Place = LEGACY_PLACE): string => [`${filesGuard(place)} || { echo ${NOT_FETCHED}; exit 0; }`, `cd ${pathsOf(place).app}`, addScript(adding), 'git write-tree'].join('\n');

const slugOf = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, SLUG_MAX) || 'work';

export const emptySaved = (orgId: string, baseSha: string, nowMs: number): SavedWork => ({ orgId, baseSha, autosave: freshAutosave(null, nowMs), ref: '', lastSha: null, held: [], lastError: null });

export const resumeShaOf = (saved: SavedWork | null, fallback: string): string => saved?.lastSha ?? fallback;

export function memorySaved(): SavedStore {
  const held = new Map<string, SavedWork>();

  const put = async (id: string, value: SavedWork, seen?: SavedWork | null): Promise<boolean> => {
    if (seen !== undefined && (held.get(id) ?? null) !== seen) {
      return false;
    }

    held.set(id, value);

    return true;
  };

  return { get: async (id) => held.get(id) ?? null, put, list: async () => [] };
}

const stillClashing = (previous: SavedWork | null, sent: Change[]): Clash[] => (previous?.clashes ?? []).filter((clash) => clash.copy !== null && sent.some((change) => change.path === clash.copy));

export const autosaveRefOf = (project: { id: string; name: string }): string => `${AUTOSAVE_REF_PREFIX}${slugOf(project.name)}-${project.id.slice(0, 8)}`;

type Sent = { fields: Partial<SavedWork>; replaces: string | null };

async function write(ctx: TickContext, state: Autosave, tree: string, previous: SavedWork, place: Place): Promise<Sent> {
  const { gh, project, run, nowMs } = ctx;
  const ref = previous.ref || autosaveRefOf(project);
  const { changes, tooBig, missing } = await collectChanges(run, await gh.baseEntries(project.repo, project.baseSha), fewOf(previous, project.baseSha), place);
  if (missing) {
    throw new Error(SaveOutcome.FilesMissing);
  }

  const { sent, held } = holdBack(changes);
  const entries: Entry[] = await Promise.all(sent.map(async (change): Promise<Entry> => ('deleted' in change ? { path: change.path, mode: '100644', type: 'blob', sha: null } : { path: change.path, mode: change.mode, type: 'blob', sha: await gh.blob(project.repo, change.base64) })));
  const treeSha = await gh.tree(project.repo, await gh.baseTree(project.repo, project.baseSha), entries);
  const sha = await gh.commit(project.repo, { message: COMMIT_MESSAGE, tree: treeSha, parent: project.baseSha });
  await gh.moveRef(project.repo, ref, sha);

  return { fields: { baseSha: project.baseSha, autosave: saved(state, tree, nowMs), ref, lastSha: sha, held: [...held, ...heldBySize(tooBig)], clashes: stillClashing(previous, sent), lastError: null, wip: WipPlace.GithubRef, web: null }, replaces: null };
}

async function writePrivate(ctx: TickContext, state: Autosave, tree: string, base: SavedWork, place: Place): Promise<Sent> {
  const { copies, project, run, nowMs } = ctx;
  if (!copies) {
    throw new Error('no private copy store');
  }

  const delta = isOwnRepo(project.repo) ? undefined : { gh: ctx.gh, repo: project.repo, baseSha: project.baseSha, few: fewOf(base, project.baseSha) };
  const made = await copyOut({ run, store: copies, orgId: project.orgId, projectId: project.id, nowMs, adding: addingOf(project.repo), delta }, place);
  if (!made.ok) {
    throw new Error(made.missing ? SaveOutcome.FilesMissing : made.tooBig ? TOO_BIG_ERROR : made.message);
  }

  return { fields: { baseSha: project.baseSha, autosave: saved(state, tree, nowMs), copy: { path: made.path, expiresAtMs: made.expiresAtMs }, held: made.held ?? base.held, wip: WipPlace.PrivateCopy, lastError: null, web: null }, replaces: base.copy?.path ?? null };
}

async function untouched({ gh, project, run }: TickContext, previous: SavedWork | null, place: Place): Promise<boolean> {
  if (previous?.lastSha || previous?.copy) {
    return false;
  }

  const { changes, tooBig, missing } = await collectChanges(run, await gh.baseEntries(project.repo, project.baseSha), undefined, place);

  return changes.length === 0 && tooBig.length === 0 && !missing;
}

async function placeOf(ctx: TickContext): Promise<WipPlace> {
  if (isOwnRepo(ctx.project.repo)) {
    return WipPlace.PrivateCopy;
  }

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

export async function autosaveTick(ctx: TickContext, place: Place = LEGACY_PLACE): Promise<Verdict> {
  const { project, store, busy, nowMs } = ctx;
  if (ctx.claim) {
    return saveOnce(ctx, ctx.claim, place);
  }
  if (busy.has(project.id)) {
    return Verdict.Busy;
  }

  busy.add(project.id);
  try {
    const saving = await underClaim({ store, projectId: project.id, seed: emptySaved(project.orgId, project.baseSha, nowMs), waitMs: 0 }, (claim) => saveOnce(ctx, claim, place));

    return saving ? saving.done : Verdict.Busy;
  } finally {
    busy.delete(project.id);
  }
}

async function saveOnce(ctx: TickContext, claim: Claim, place: Place): Promise<Verdict> {
  const { project, store, nowMs, run, copies } = ctx;
  const tree = (await run(treeScript(addingOf(project.repo), place))).trim();
  if (tree === NOT_FETCHED || tree === '') {
    return Verdict.Wait;
  }

  const base = (await store.get(project.id)) as SavedWork;
  const keep = (fields: Partial<SavedWork>) => changeAs(store, project.id, claim, (now) => ({ ...now, ...fields }));
  if (tree === NOT_ADDED) {
    await keep({ autosave: failed(base.autosave, nowMs), lastError: NOT_ADDED_ERROR });

    return Verdict.Wait;
  }

  const { state, verdict } = observe(base.autosave, tree, nowMs, ctx.urgency);
  if (verdict !== Verdict.Save) {
    await keep({ baseSha: project.baseSha, autosave: state });

    return verdict;
  }

  try {
    if (await untouched(ctx, base, place)) {
      await keep({ baseSha: project.baseSha, autosave: { ...saved(state, tree, nowMs), savedAtMs: state.savedAtMs }, lastError: null });

      return Verdict.Idle;
    }

    const { fields, replaces } = (await placeOf(ctx)) === WipPlace.PrivateCopy ? await writePrivate(ctx, state, tree, base, place) : await write(ctx, state, tree, base, place);
    await keep(fields);
    replaces && (await copies?.remove(replaces).catch(() => undefined));
  } catch (error) {
    if (error instanceof ClaimLost) {
      throw error;
    }

    await keep({ autosave: failed(state, nowMs), lastError: errorOf(project, error) });
  }

  return Verdict.Save;
}
