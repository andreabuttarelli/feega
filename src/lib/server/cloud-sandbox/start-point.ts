import { carryPrefixOf } from '../../../../packages/carry-on/src/ref';
import { autosaveRefOf, emptySaved, type SavedStore, type SavedWork } from './autosave';
import { Clashed, copyNameOf, type Clash } from './clash';
import type { BaseEntry } from './collect';
import type { GithubSave } from './github-write';
import { change } from './saved-claim';
import type { Entry } from './save-out';
import { isOwnRepo } from './own-files';

export type StartPoint = { sha: string | null; resumeSha: string | null; clashes: Clash[] };

export type StartAsk = {
  gh: GithubSave | null;
  store: SavedStore;
  project: { id: string; repo: string; orgId: string; name: string };
  saved: SavedWork | null;
  headSha: string | null;
  person: string | null;
  nowMs: number;
};

type Work = { base: string; tip: string };

type Merged = { entries: Entry[]; clashes: Clash[] };

const COMMIT_MESSAGE = 'Feega autosave [skip ci]';
const FILE_MODE = '100644';

const same = (a: BaseEntry | undefined, b: BaseEntry | undefined): boolean => a?.sha === b?.sha && a?.mode === b?.mode;

const mapOf = (entries: BaseEntry[]): Map<string, BaseEntry> => new Map(entries.map((entry) => [entry.path, entry]));

const entryOf = (path: string, file: BaseEntry | undefined): Entry => ({ path, mode: file?.mode ?? FILE_MODE, type: 'blob', sha: file?.sha ?? null });

export function threeWay(base: BaseEntry[], ours: BaseEntry[], theirs: BaseEntry[]): Merged {
  const [b, o, t] = [mapOf(base), mapOf(ours), mapOf(theirs)];
  const taken = new Set([...o.keys(), ...t.keys()]);
  const entries: Entry[] = [];
  const clashes: Clash[] = [];

  for (const path of [...new Set([...b.keys(), ...o.keys(), ...t.keys()])].sort()) {
    if (same(o.get(path), t.get(path)) || same(o.get(path), b.get(path))) {
      continue;
    }
    if (same(t.get(path), b.get(path))) {
      entries.push(entryOf(path, o.get(path)));
      continue;
    }
    if (!o.has(path)) {
      clashes.push({ path, copy: null, what: Clashed.DeletedHere });
      continue;
    }
    if (!t.has(path)) {
      entries.push(entryOf(path, o.get(path)));
      clashes.push({ path, copy: null, what: Clashed.DeletedOnGithub });
      continue;
    }

    const copy = copyNameOf(path, taken);
    taken.add(copy);
    entries.push(entryOf(path, o.get(path)), entryOf(copy, t.get(path)));
    clashes.push({ path, copy, what: Clashed.BothChanged });
  }

  return { entries, clashes };
}

const unmerged = (saved: SavedWork | null, headSha: string | null): StartPoint => ({ sha: saved?.lastSha ? saved.baseSha : (headSha ?? saved?.baseSha ?? null), resumeSha: saved?.lastSha ?? null, clashes: [] });

const restarted = (now: SavedWork, fields: Partial<SavedWork>): SavedWork => ({ ...now, ...fields, lastError: null, autosave: { ...now.autosave, savedTree: null, seenTree: null } });

async function mergeOnto(gh: GithubSave, { project, saved, headSha, store }: StartAsk & { saved: SavedWork; headSha: string }): Promise<StartPoint> {
  const { repo } = project;
  const [base, ours, theirs] = await Promise.all([gh.baseEntries(repo, saved.baseSha), gh.baseEntries(repo, saved.lastSha as string), gh.baseEntries(repo, headSha)]);
  const { entries, clashes } = threeWay(base, ours, theirs);
  const resumeSha = entries.length === 0 ? null : await gh.commit(repo, { message: COMMIT_MESSAGE, tree: await gh.tree(repo, await gh.baseTree(repo, headSha), entries), parent: headSha });
  if (resumeSha) {
    await gh.moveRef(repo, saved.ref, resumeSha);
  }

  await change(store, project.id, (now) => restarted(now ?? saved, { baseSha: headSha, lastSha: resumeSha, clashes }));

  return { sha: headSha, resumeSha, clashes };
}

const timeOf = async (gh: GithubSave, repo: string, sha: string): Promise<{ atMs: number; parent: string | null }> => (gh.commitInfo as NonNullable<GithubSave['commitInfo']>)(repo, sha);

async function newestCarry(gh: GithubSave, { project, saved, person }: StartAsk): Promise<Work | null> {
  if (!person || !gh.matchingRefs || !gh.commitInfo) {
    return null;
  }

  const refs = await gh.matchingRefs(project.repo, carryPrefixOf(person));
  const carried = await Promise.all(refs.map(async ({ sha }) => ({ sha, ...(await timeOf(gh, project.repo, sha)) })));
  const newest = carried.filter((entry) => entry.parent).sort((a, b) => b.atMs - a.atMs)[0];
  if (!newest) {
    return null;
  }
  if (saved?.lastSha && (await timeOf(gh, project.repo, saved.lastSha)).atMs >= newest.atMs) {
    return null;
  }

  return { base: newest.parent as string, tip: newest.sha };
}

async function foldOnto(gh: GithubSave, repo: string, headSha: string, works: Work[]): Promise<{ sha: string | null; clashes: Clash[] }> {
  let tip = headSha;
  const clashes: Clash[] = [];

  for (const work of works) {
    const [base, ours, theirs] = await Promise.all([gh.baseEntries(repo, work.base), gh.baseEntries(repo, work.tip), gh.baseEntries(repo, tip)]);
    const merged = threeWay(base, ours, theirs);
    clashes.push(...merged.clashes);
    if (merged.entries.length > 0) {
      tip = await gh.commit(repo, { message: COMMIT_MESSAGE, tree: await gh.tree(repo, await gh.baseTree(repo, tip), merged.entries), parent: tip });
    }
  }

  return { sha: tip === headSha ? null : tip, clashes };
}

async function mergeCarry(gh: GithubSave, ask: StartAsk & { headSha: string }, carry: Work): Promise<StartPoint> {
  const { project, saved, headSha, store, nowMs } = ask;
  const works: Work[] = [...(saved?.lastSha ? [{ base: saved.baseSha, tip: saved.lastSha }] : []), carry];
  const { sha: resumeSha, clashes } = await foldOnto(gh, project.repo, headSha, works);
  const row = saved ?? emptySaved(project.orgId, headSha, nowMs);
  const ref = row.ref || autosaveRefOf(project);
  if (resumeSha) {
    await gh.moveRef(project.repo, ref, resumeSha);
  }

  await change(store, project.id, (now) => restarted(now ?? row, { ref, baseSha: headSha, lastSha: resumeSha, clashes }));

  return { sha: headSha, resumeSha, clashes };
}

export async function startPointOf(ask: StartAsk): Promise<StartPoint> {
  if (isOwnRepo(ask.project.repo)) {
    return unmerged(ask.saved, ask.headSha);
  }

  const { gh, saved, headSha } = ask;
  if (gh && headSha) {
    try {
      const carry = await newestCarry(gh, ask);
      if (carry) {
        return await mergeCarry(gh, { ...ask, headSha }, carry);
      }
    } catch {
      return unmerged(saved, headSha);
    }
  }
  if (!saved?.lastSha || !headSha || headSha === saved.baseSha || !gh) {
    return unmerged(saved, headSha);
  }

  try {
    return await mergeOnto(gh, { ...ask, saved, headSha });
  } catch {
    return unmerged(saved, headSha);
  }
}
