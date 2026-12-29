import { gunzipSync } from 'node:zlib';
import type { SavedWork } from '$lib/server/cloud-sandbox/autosave';
import type { Clash } from '$lib/server/cloud-sandbox/clash';
import { copyIsNewest, isDeltaPath, storedCopyOf, type CopyStore, type Delta } from '$lib/server/cloud-sandbox/copy';
import type { GithubSave } from '$lib/server/cloud-sandbox/github-write';
import type { TeamProject } from '$lib/server/cloud/project-access';
import type { Snapshot } from '$lib/server/mcp/ports';
import { bytesOver, merged, type Bytes, type Files } from './work-files';

export type Work = { headSha: string; head: Files; base: Files; ours: Files; files: Files; bytes: Bytes; clashes: Clash[] };

export type WorkAsk = { gh: GithubSave; copies?: CopyStore; saved: SavedWork | null; branch: Snapshot; project: TeamProject & { repo: string } };

export const hasWork = (saved: SavedWork | null): saved is SavedWork => saved !== null && (saved.lastSha !== null || Boolean(saved.copy));

async function deltaOver({ gh, copies, project }: WorkAsk, saved: SavedWork, bytes: Bytes): Promise<{ base: Files; ours: Files }> {
  const path = copies ? await storedCopyOf(copies, { orgId: project.orgId, projectId: project.id }, saved) : null;
  if (!copies || !path || !isDeltaPath(path)) {
    throw new Error('the saved copy cannot be read here');
  }

  const delta = JSON.parse(gunzipSync(await copies.read(path)).toString()) as Delta;
  const base = bytes.seen(await gh.baseEntries(project.repo, delta.base));
  const ours = new Map(base);
  for (const gone of delta.deleted) {
    ours.delete(gone);
  }
  for (const file of delta.files) {
    const content = Buffer.from(file.base64, 'base64');
    ours.set(file.path, { path: file.path, mode: file.mode, sha: bytes.keep(content), size: content.length });
  }

  return { base, ours };
}

async function oursOf(ask: WorkAsk, saved: SavedWork, bytes: Bytes, head: Files): Promise<{ base: Files; ours: Files }> {
  if (copyIsNewest(saved)) {
    return deltaOver(ask, saved, bytes);
  }
  const filesAt = async (sha: string) => bytes.seen(await ask.gh.baseEntries(ask.project.repo, sha));
  const [base, ours] = await Promise.all([saved.baseSha === ask.branch.commit ? head : filesAt(saved.baseSha), filesAt(saved.lastSha as string)]);

  return { base, ours };
}

export async function workOf(ask: WorkAsk): Promise<Work> {
  const { gh, saved, branch, project } = ask;
  if (!branch.commit) {
    throw new Error('the current version is unknown');
  }

  const bytes = bytesOver(branch.blob);
  const head = bytes.seen(await gh.baseEntries(project.repo, branch.commit));
  if (!hasWork(saved)) {
    return { headSha: branch.commit, head, base: head, ours: head, files: head, bytes, clashes: [] };
  }

  const { base, ours } = await oursOf(ask, saved, bytes, head);
  const { files, clashes } = await merged({ base, ours, theirs: head }, bytes);

  return { headSha: branch.commit, head, base, ours, files, bytes, clashes };
}
