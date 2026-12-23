import { carryPrefixOf, carryRefOf } from '../../../../packages/carry-on/src/ref';
import type { WireFile } from '../../../../packages/carry-on/src/wire';
import type { BaseEntry } from '../cloud-sandbox/collect';
import type { GithubSave } from '../cloud-sandbox/github-write';

export enum From {
  Cloud = 'Cloud',
  Computer = 'another computer'
}

export type NewerGithub = Required<Pick<GithubSave, 'baseEntries' | 'matchingRefs' | 'commitInfo' | 'readBlob'>>;

export type NewerAsk = { repo: string; person: string; place: string; afterMs: number; cloud: { baseSha: string; lastSha: string } | null };

export type Newer = { from: From; atMs: number; base: string; files: WireFile[] };

type Candidate = { from: From; atMs: number; base: string; tip: string };

const REGULAR_MODES = new Set(['100644', '100755']);

async function cloudCandidate(gh: NewerGithub, { repo, cloud }: NewerAsk): Promise<Candidate[]> {
  if (!cloud || cloud.baseSha === cloud.lastSha) {
    return [];
  }

  return [{ from: From.Cloud, atMs: (await gh.commitInfo(repo, cloud.lastSha)).atMs, base: cloud.baseSha, tip: cloud.lastSha }];
}

async function computerCandidates(gh: NewerGithub, { repo, person, place }: NewerAsk): Promise<Candidate[]> {
  const own = carryRefOf({ person, place });
  const refs = (await gh.matchingRefs(repo, carryPrefixOf(person))).filter(({ ref }) => ref !== own);
  const found: Candidate[] = [];

  for (const { sha } of refs) {
    const { atMs, parent } = await gh.commitInfo(repo, sha);
    if (parent) {
      found.push({ from: From.Computer, atMs, base: parent, tip: sha });
    }
  }

  return found;
}

const keyOf = ({ mode, sha }: BaseEntry): string => `${mode} ${sha}`;

async function filesBetween(gh: NewerGithub, repo: string, { base, tip }: Candidate): Promise<WireFile[]> {
  const [before, after] = await Promise.all([gh.baseEntries(repo, base), gh.baseEntries(repo, tip)]);
  const was = new Map(before.map((entry) => [entry.path, entry]));
  const now = new Map(after.map((entry) => [entry.path, entry]));
  const files: WireFile[] = [];

  for (const entry of after) {
    const old = was.get(entry.path);
    if (REGULAR_MODES.has(entry.mode) && (!old || keyOf(old) !== keyOf(entry))) {
      files.push({ path: entry.path, mode: entry.mode, base64: await gh.readBlob(repo, entry.sha) });
    }
  }
  for (const entry of before) {
    if (!now.has(entry.path) && REGULAR_MODES.has(entry.mode)) {
      files.push({ path: entry.path, deleted: true });
    }
  }

  return files;
}

export async function newerWork(gh: NewerGithub, ask: NewerAsk): Promise<Newer | null> {
  try {
    const candidates = [...(await cloudCandidate(gh, ask)), ...(await computerCandidates(gh, ask))].filter((one) => one.atMs > ask.afterMs);
    const newest = candidates.sort((a, b) => b.atMs - a.atMs)[0];
    if (!newest) {
      return null;
    }

    return { from: newest.from, atMs: newest.atMs, base: newest.base, files: await filesBetween(gh, ask.repo, newest) };
  } catch {
    return null;
  }
}
