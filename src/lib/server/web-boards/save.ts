import { gzipSync } from 'node:zlib';
import { autosaveRefOf, emptySaved, freshAutosave, type SavedWork, type WebEdits } from '$lib/server/cloud-sandbox/autosave';
import { COPY_MAX_BYTES, COPY_TTL_MS, type Delta } from '$lib/server/cloud-sandbox/copy';
import { ClaimLost, changeAs, underClaim, type Claim } from '$lib/server/cloud-sandbox/saved-claim';
import { GithubRefused, type Entry } from '$lib/server/cloud-sandbox/save-out';
import type { Deps } from '$lib/server/cloud-sandbox/service';
import { WipPlace, visibilityOf, wipPlaceOf } from '$lib/server/cloud-sandbox/visibility';
import type { TeamProject } from '$lib/server/cloud/project-access';
import type { Snapshot } from '$lib/server/mcp/ports';
import { applyEdits, type Conflict, type Sheet } from '$lib/web-boards/edits';
import { BoardsRefusal } from '$lib/web-boards/types';
import { BOARDS_DIR, slug } from '../../../../packages/boards/src/model';
import { holdBack } from '../../../../packages/carry-on/src/secrets';
import { checkedEdits, invalid, type Asked } from './edit-input';
import { LIMITS } from './limits';
import { openInCloud } from './owned';
import { BoardsRefused } from './refused';
import { workOf, type Work } from './work';
import { boardDir, hasBoard, sheetOf, withSheet, type Files } from './work-files';

export type Saving = { deps: Deps; project: TeamProject & { repo: string }; snapshot: () => Promise<Snapshot> };

type Made = { files: Files; sheet: Sheet; conflicts: Conflict[] };

export type SavedSheet = { sheet: Sheet; conflicts: Conflict[]; read: (sha: string) => Promise<Buffer> };

type Placed = Partial<SavedWork> & { replaces?: string | null };

const COMMIT_MESSAGE = 'Feega autosave [skip ci]';
const CLAIM_WAIT_MS = 10_000;

const refuse = (refusal: BoardsRefusal, item: string | null = null): never => {
  throw new BoardsRefused(refusal, item);
};

const fileEntry = (path: string, files: Files): Entry => ({ path, mode: files.get(path)?.mode ?? '100644', type: 'blob', sha: files.get(path)?.sha ?? null });

const differing = (from: Files, to: Files): string[] => [...new Set([...from.keys(), ...to.keys()])].filter((path) => from.get(path)?.sha !== to.get(path)?.sha || from.get(path)?.mode !== to.get(path)?.mode);

const itemIn = (path: string): string => path.split('/').pop()!.split('.')[0];

function refuseSecrets(work: Work, files: Files): void {
  const fresh = differing(work.files, files).flatMap((path) => {
    const bytes = work.bytes.kept(files.get(path)?.sha ?? '');

    return bytes ? [{ path, mode: '100644', base64: bytes.toString('base64') }] : [];
  });
  const [held] = holdBack(fresh).held;
  if (held) {
    refuse(BoardsRefusal.Secret, itemIn(held.path));
  }
}

function webEditsOf(work: Work, files: Files, known: WebEdits | null | undefined): WebEdits {
  const sha = (from: Files, path: string) => from.get(path)?.sha ?? null;
  const paths = differing(work.ours, files).filter((path) => path.startsWith(`${BOARDS_DIR}/`));
  const byWeb = paths.filter((path) => sha(work.ours, path) !== sha(work.base, path) || sha(files, path) !== sha(work.head, path));

  return { ...Object.fromEntries(byWeb.map((path) => [path, sha(work.ours, path)])), ...known };
}

async function onRef({ deps, project }: Saving, work: Work, files: Files, ref: string): Promise<Placed> {
  const gh = (await deps.github!(project.orgId))!;
  const entries = differing(work.head, files).map((path) => fileEntry(path, files));
  for (const entry of entries) {
    const bytes = work.bytes.kept(entry.sha ?? '');
    if (bytes) {
      await gh.blob(project.repo, bytes.toString('base64'));
    }
  }

  const tip = (await gh.matchingRefs!(project.repo, ref)).find((one) => one.ref === ref)?.sha ?? null;
  const tree = await gh.tree(project.repo, await gh.baseTree(project.repo, work.headSha), entries);
  const lastSha = await gh.commit(project.repo, { message: COMMIT_MESSAGE, tree, parent: tip ?? work.headSha });
  await gh.advanceRef!(project.repo, ref, tip, lastSha);

  return { ref, lastSha, wip: WipPlace.GithubRef };
}

async function onCopy({ deps, project }: Saving, work: Work, files: Files, ref: string, saved: SavedWork): Promise<Placed> {
  const nowMs = deps.nowMs();
  const paths = differing(work.head, files);
  const kept = paths.filter((path) => files.has(path));
  const delta: Delta = {
    base: work.headSha,
    deleted: paths.filter((path) => !files.has(path)),
    files: await Promise.all(kept.map(async (path) => ({ path, mode: files.get(path)!.mode, base64: (await work.bytes.read(files.get(path)!.sha)).toString('base64') })))
  };
  const packed = gzipSync(JSON.stringify(delta));
  if (packed.length > COPY_MAX_BYTES) {
    refuse(BoardsRefusal.TooLarge);
  }

  const path = `${project.orgId}/${project.id}/${nowMs}.json.gz`;
  await deps.copies!.put(path, packed);
  const stored = await deps.copies!.list(path);
  if (!stored.some((entry) => entry.path === path)) {
    throw new Error('the copy could not be stored');
  }

  return { ref, copy: { path, expiresAtMs: nowMs + COPY_TTL_MS }, wip: WipPlace.PrivateCopy, replaces: saved.copy?.path ?? null };
}

async function keep(ask: Saving, work: Work, files: Files, claim: Claim): Promise<void> {
  const { deps, project } = ask;
  const gh = (await deps.github!(project.orgId))!;
  const saved = (await deps.saved!.get(project.id))!;
  const ref = saved.ref || autosaveRefOf(project);
  const place = wipPlaceOf(await visibilityOf(gh, project.repo));
  const { replaces, ...placed } = place === WipPlace.GithubRef ? await onRef(ask, work, files, ref) : await onCopy(ask, work, files, ref, saved);
  if (await openInCloud(deps, project, saved)) {
    refuse(BoardsRefusal.Owned);
  }

  const nowMs = deps.nowMs();
  const savedAtMs = placed.copy ? placed.copy.expiresAtMs - COPY_TTL_MS : nowMs;
  await changeAs(deps.saved!, project.id, claim, (now) => ({
    ...now,
    ...placed,
    baseSha: work.headSha,
    clashes: [...(now.clashes ?? []), ...work.clashes],
    lastError: null,
    autosave: { ...freshAutosave(null, nowMs), savedAtMs },
    web: webEditsOf(work, files, now.web)
  }));
  if (replaces && replaces !== placed.copy?.path) {
    await deps.copies!.remove(replaces).catch(() => undefined);
  }
  if (await openInCloud(deps, project, await deps.saved!.get(project.id))) {
    refuse(BoardsRefusal.Owned);
  }
}

const asRefused = (error: unknown): never => {
  if (error instanceof ClaimLost || error instanceof GithubRefused) {
    throw new BoardsRefused(BoardsRefusal.Busy);
  }
  throw error;
};

async function underSave(ask: Saving, make: (work: Work) => Promise<Made>): Promise<SavedSheet> {
  const { deps, project } = ask;
  const [store, gh] = [deps.saved, await deps.github?.(project.orgId)];
  if (!store || !gh) {
    return refuse(BoardsRefusal.NoConnection);
  }
  const known = await store.get(project.id);
  if (await openInCloud(deps, project, known)) {
    refuse(BoardsRefusal.Owned);
  }

  const seed = known ?? emptySaved(project.orgId, (await ask.snapshot()).commit ?? '', deps.nowMs());
  const outcome = await underClaim({ store, projectId: project.id, seed, waitMs: CLAIM_WAIT_MS }, async (claim) => {
    const work = await workOf({ gh, copies: deps.copies, saved: await store.get(project.id), branch: await ask.snapshot(), project });
    const made = await make(work);
    refuseSecrets(work, made.files);
    if (differing(work.files, made.files).length > 0) {
      await keep(ask, work, made.files, claim);
    }

    return { sheet: made.sheet, conflicts: made.conflicts, read: work.bytes.read };
  }).catch(asRefused);

  return outcome?.done ?? refuse(BoardsRefusal.Busy);
}

export function saveBoard(ask: Saving, board: string, asked: Asked): Promise<SavedSheet> {
  return underSave(ask, async (work) => {
    const now = await sheetOf(work.files, work.bytes, board);
    if (!now) {
      return refuse(BoardsRefusal.NotFound);
    }

    const offered = new Set(Object.values(now.versions));
    const read = async (sha: string): Promise<Buffer> => {
      const bytes = asked.contents.get(sha);
      if (!bytes && !offered.has(sha)) {
        throw invalid();
      }
      bytes && work.bytes.keep(bytes);

      return bytes ?? work.bytes.read(sha);
    };
    const { sheet, conflicts } = applyEdits(now, await checkedEdits(asked.edits, now, read));
    if (sheet.items.length > LIMITS.items && sheet.items.length > now.items.length) {
      refuse(BoardsRefusal.TooLarge);
    }

    const files = withSheet(work.files, work.bytes, board, now, sheet);
    if ((files.get(`${boardDir(board)}board.json`)?.size ?? 0) > LIMITS.layoutBytes) {
      refuse(BoardsRefusal.TooLarge);
    }

    return { files, sheet, conflicts };
  });
}

export async function createBoard(ask: Saving, title: string): Promise<string> {
  let id = '';
  await underSave(ask, async (work) => {
    const boards = new Set([...work.files.keys()].filter((path) => path.startsWith(`${BOARDS_DIR}/`)).map((path) => path.split('/')[2]));
    if (boards.size >= LIMITS.boards) {
      refuse(BoardsRefusal.TooLarge);
    }
    id = slug(title, (one) => boards.has(one) || hasBoard(work.files, one));
    const sheet: Sheet = { title, items: [], versions: {} };

    return { files: withSheet(work.files, work.bytes, id, null, sheet), sheet, conflicts: [] };
  });

  return id;
}
