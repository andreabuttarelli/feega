import { gunzipSync } from 'node:zlib';
import type { MachineDeps } from './autosave-all';
import { savingOf, type SaveTarget, type SavedWork, type Saving } from './autosave';
import type { Clash } from './clash';
import { copyIsNewest, isDeltaPath, type Delta } from './copy';
import { pathsOf } from './places';
import { change } from './saved-claim';
import { deltaScript, reportOf } from './update-in-place';

type Bringing = { path: string; exec: boolean; content: string };

const EXECUTABLE = '100755';
const IN_PLACE = 'true';

async function contentsNow(deps: MachineDeps, saving: Saving, saved: SavedWork, paths: string[]): Promise<Bringing[]> {
  const { row, repo } = saving;
  const wanted = new Set(paths);
  const gh = await deps.github(row.orgId);
  if (!gh?.readBlob) {
    throw new Error('the saved files could not be read');
  }

  const inCommit = async (commit: string): Promise<Bringing[]> => {
    const entries = (await gh.baseEntries(repo, commit)).filter((entry) => wanted.has(entry.path));

    return Promise.all(entries.map(async (entry) => ({ path: entry.path, exec: entry.mode === EXECUTABLE, content: await gh.readBlob!(repo, entry.sha) })));
  };

  if (!saved.copy || !copyIsNewest(saved)) {
    return inCommit(saved.lastSha ?? saved.baseSha);
  }
  if (!deps.copies || !isDeltaPath(saved.copy.path)) {
    throw new Error('the saved copy could not be read');
  }

  const delta = JSON.parse(gunzipSync(await deps.copies.read(saved.copy.path)).toString()) as Delta;
  const changed = new Set([...delta.deleted, ...delta.files.map((file) => file.path)]);
  const own = delta.files.filter((file) => wanted.has(file.path)).map((file) => ({ path: file.path, exec: file.mode === EXECUTABLE, content: file.base64 }));

  return [...own, ...(await inCommit(delta.base)).filter((file) => !changed.has(file.path))];
}

export async function bringWebEdits(deps: MachineDeps, target: SaveTarget, prefetched?: SavedWork | null): Promise<Clash[]> {
  const saving = savingOf(target);
  const { row, projectId, place: where } = saving;
  const saved = prefetched === undefined ? ((await deps.saved?.get(projectId)) ?? null) : prefetched;
  const edits = saved?.web;
  if (!deps.saved || !saved || !edits) {
    return [];
  }

  const files = await contentsNow(deps, saving, saved, Object.keys(edits));
  const before = Object.fromEntries(Object.entries(edits).filter(([, sha]) => sha !== null));
  await deps.provider.write(row.providerName, pathsOf(where).updateDelta, JSON.stringify({ before, files }));

  const done = await deps.provider.run(row.providerName, { cmd: 'bash', args: ['-c', deltaScript({ fetchDelta: IN_PLACE }, where)] });
  const report = done.exitCode === 0 ? reportOf(done.stdout) : null;
  if (!report) {
    throw new Error('the saved board edits did not reach the machine');
  }

  await change(deps.saved, projectId, (now) => (now ? { ...now, web: null } : null));

  return report.clashes;
}
