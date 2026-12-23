import { parseCarryRef } from '../../../../packages/carry-on/src/ref';
import { holdBack, type Held } from '../../../../packages/carry-on/src/secrets';
import type { SnapshotBody } from '../../../../packages/carry-on/src/wire';
import type { GithubSave } from '../cloud-sandbox/github-write';
import { GithubRefusal, GithubRefused, type Change, type Entry } from '../cloud-sandbox/save-out';
import { Visibility } from '../cloud-sandbox/visibility';

export enum CarryRefusal {
  NoWrite = 'no-write',
  PublicRepo = 'public-repo',
  BaseUnknown = 'base-unknown',
  Protected = 'protected',
  Failed = 'failed'
}

export type CarryGithub = Pick<GithubSave, 'blob' | 'baseTree' | 'tree' | 'commit' | 'moveRef'> & Pick<GithubSave, 'visibility'>;

export type CarryAsk = { repo: string; ref: string; body: SnapshotBody };

export type CarryResult = { ok: true; ref: string; sha: string; held: Held[] } | { ok: false; refusal: CarryRefusal };

const COMMIT_MESSAGE = 'Feega carry-on [skip ci]';

const REFUSAL_OF: Partial<Record<GithubRefusal, CarryRefusal>> = {
  [GithubRefusal.NoWrite]: CarryRefusal.NoWrite,
  [GithubRefusal.Protected]: CarryRefusal.Protected
};

const refused = (refusal: CarryRefusal): CarryResult => ({ ok: false, refusal });

async function entryOf(gh: CarryGithub, repo: string, change: Change): Promise<Entry> {
  if ('deleted' in change) {
    return { path: change.path, mode: '100644', type: 'blob', sha: null };
  }

  return { path: change.path, mode: change.mode, type: 'blob', sha: await gh.blob(repo, change.base64) };
}

export async function saveCarry(gh: CarryGithub, { repo, ref, body }: CarryAsk): Promise<CarryResult> {
  if (!parseCarryRef(ref)) {
    return refused(CarryRefusal.Failed);
  }
  if (((await gh.visibility?.(repo)) ?? Visibility.Unknown) !== Visibility.Private) {
    return refused(CarryRefusal.PublicRepo);
  }

  const { sent, held } = holdBack(body.files as Change[]);

  let baseTree: string;
  try {
    baseTree = await gh.baseTree(repo, body.base);
  } catch {
    return refused(CarryRefusal.BaseUnknown);
  }

  try {
    const entries = await Promise.all(sent.map((change) => entryOf(gh, repo, change)));
    const tree = await gh.tree(repo, baseTree, entries);
    const sha = await gh.commit(repo, { message: COMMIT_MESSAGE, tree, parent: body.base });
    await gh.moveRef(repo, ref, sha);

    return { ok: true, ref, sha, held };
  } catch (error) {
    return refused((error instanceof GithubRefused && REFUSAL_OF[error.refusal]) || CarryRefusal.Failed);
  }
}
