import type { SavedStore, SavedWork } from './autosave';
import { Clashed, copyNameOf, type Clash } from './clash';
import type { BaseEntry } from './collect';
import type { GithubSave } from './github-write';
import type { Entry } from './save-out';

export type StartPoint = { sha: string | null; resumeSha: string | null; clashes: Clash[] };

export type StartAsk = {
  gh: GithubSave | null;
  store: SavedStore;
  project: { id: string; repo: string };
  saved: SavedWork | null;
  headSha: string | null;
};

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

async function mergeOnto(gh: GithubSave, { project, saved, headSha, store }: StartAsk & { saved: SavedWork; headSha: string }): Promise<StartPoint> {
  const { repo } = project;
  const [base, ours, theirs] = await Promise.all([gh.baseEntries(repo, saved.baseSha), gh.baseEntries(repo, saved.lastSha as string), gh.baseEntries(repo, headSha)]);
  const { entries, clashes } = threeWay(base, ours, theirs);
  const resumeSha = entries.length === 0 ? null : await gh.commit(repo, { message: COMMIT_MESSAGE, tree: await gh.tree(repo, await gh.baseTree(repo, headSha), entries), parent: headSha });
  if (resumeSha) {
    await gh.moveRef(repo, saved.ref, resumeSha);
  }

  await store.put(project.id, { ...saved, baseSha: headSha, lastSha: resumeSha, clashes, lastError: null, autosave: { ...saved.autosave, savedTree: null, seenTree: null } });

  return { sha: headSha, resumeSha, clashes };
}

export async function startPointOf(ask: StartAsk): Promise<StartPoint> {
  const { gh, saved, headSha } = ask;
  if (!saved?.lastSha || !headSha || headSha === saved.baseSha || !gh) {
    return unmerged(saved, headSha);
  }

  try {
    return await mergeOnto(gh, { ...ask, saved, headSha });
  } catch {
    return unmerged(saved, headSha);
  }
}
