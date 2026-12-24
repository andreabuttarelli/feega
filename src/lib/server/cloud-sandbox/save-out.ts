import { randomBytes } from 'node:crypto';

export enum GithubRefusal {
  NoWrite = 'no-write',
  Protected = 'protected',
  Exists = 'exists',
  Moved = 'moved',
  Missing = 'missing',
  Other = 'other'
}

export class GithubRefused extends Error {
  constructor(
    readonly refusal: GithubRefusal,
    readonly status?: number
  ) {
    super(`GitHub refused: ${refusal}`);
  }
}

export type Entry = { path: string; mode: string; type: 'blob'; sha: string | null };

export type GithubWrite = {
  defaultBranch: (repo: string) => Promise<string>;
  blob: (repo: string, base64: string) => Promise<string>;
  baseTree: (repo: string, commit: string) => Promise<string>;
  tree: (repo: string, base: string, entries: Entry[]) => Promise<string>;
  commit: (repo: string, made: { message: string; tree: string; parent: string }) => Promise<string>;
  createRef: (repo: string, branch: string, sha: string) => Promise<void>;
  updateRef: (repo: string, branch: string, sha: string) => Promise<void>;
  moveRef: (repo: string, ref: string, sha: string) => Promise<void>;
  isMerged: (repo: string, sha: string) => Promise<boolean>;
  deleteRef: (repo: string, ref: string) => Promise<void>;
  findPull: (repo: string, head: string) => Promise<string | null>;
  openPull: (repo: string, pull: { head: string; base: string; title: string; body: string }) => Promise<string>;
};

export type FileMode = '100644' | '100755' | '120000';

export type Change = { path: string; deleted: true } | { path: string; mode: FileMode; base64: string };

export type SaveAsk = {
  repo: string;
  baseSha: string;
  name: string;
  changes: Change[];
  existing: { branch: string; sha: string; pullUrl?: string | null } | null;
  pull: boolean;
  nowMs: number;
};

export enum SaveOutcome {
  Saved = 'saved',
  Nothing = 'nothing',
  NoWrite = 'no-write',
  Protected = 'protected',
  Moved = 'moved',
  TooBig = 'too-big',
  FilesMissing = 'files-missing',
  Failed = 'failed'
}

export type Saved = { outcome: SaveOutcome.Saved; branch: string; sha: string; pullUrl: string | null; pullError: string | null };

export type NotSaved = { outcome: Exclude<SaveOutcome, SaveOutcome.Saved>; message: string; status?: number };

export type SaveResult = Saved | NotSaved;

export const BRANCH_PREFIX = 'feega/';
export const AUTOSAVE_REF_PREFIX = 'refs/feega/autosave/';

const MESSAGES: Record<Exclude<SaveOutcome, SaveOutcome.Saved>, string> = {
  [SaveOutcome.Nothing]: 'There is nothing to save: the files match the repository.',
  [SaveOutcome.NoWrite]: 'The Feega GitHub App cannot write to this repo. In GitHub, open the app settings for this repo and give Feega Contents and Pull requests write access, then save again.',
  [SaveOutcome.Protected]: 'GitHub refused the branch because it is protected by a rule. Allow branches named feega/* in the rules, then save again.',
  [SaveOutcome.Moved]: 'The saved branch changed on GitHub since the last save, so Feega did not overwrite it. Open the branch on GitHub and merge it, or save to a new branch.',
  [SaveOutcome.TooBig]: 'Some files are too big to save to GitHub from here.',
  [SaveOutcome.FilesMissing]: 'Most files of this project are gone on the machine, so Feega kept the last save as it was.',
  [SaveOutcome.Failed]: 'GitHub did not accept the save. Nothing was changed on GitHub.'
};

const PULL_ERROR = 'The branch was saved but the pull request could not be opened. Open one from the branch on GitHub.';
const SHORT_ID_BYTES = 2;
const SLUG_MAX = 30;
const COMMIT_TITLE = 'Edits made in Feega Cloud';

const REFUSAL_OUTCOME: Record<GithubRefusal, Exclude<SaveOutcome, SaveOutcome.Saved>> = {
  [GithubRefusal.NoWrite]: SaveOutcome.NoWrite,
  [GithubRefusal.Protected]: SaveOutcome.Protected,
  [GithubRefusal.Exists]: SaveOutcome.Failed,
  [GithubRefusal.Moved]: SaveOutcome.Moved,
  [GithubRefusal.Missing]: SaveOutcome.Failed,
  [GithubRefusal.Other]: SaveOutcome.Failed
};

export const refusalMessage = (refusal: GithubRefusal): string => MESSAGES[REFUSAL_OUTCOME[refusal]];

export const notSaved = (outcome: NotSaved['outcome'], status?: number): NotSaved => ({ outcome, message: MESSAGES[outcome], ...(status !== undefined && { status }) });

export const notSavedBy = (error: GithubRefused): NotSaved => notSaved(REFUSAL_OUTCOME[error.refusal], error.status);

export const logRefused = (project: { id: string; orgId: string }, error: string): void => console.warn(JSON.stringify({ event: 'sandbox_save_refused', projectId: project.id, orgId: project.orgId, error }));

export const errorCodeOf = (result: NotSaved): string | null => {
  if (result.outcome === SaveOutcome.Nothing) {
    return null;
  }

  return result.outcome === SaveOutcome.Failed && result.status !== undefined ? `${result.outcome}:${result.status}` : result.outcome;
};

const slugOf = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, SLUG_MAX).replace(/-+$/, '') || 'work';

const dayOf = (nowMs: number): string => new Date(nowMs).toISOString().slice(0, 10).replaceAll('-', '');

export const branchNameOf = (name: string, nowMs: number): string => `${BRANCH_PREFIX}${slugOf(name)}-${dayOf(nowMs)}-${randomBytes(SHORT_ID_BYTES).toString('hex')}`;

async function entryOf(gh: GithubWrite, repo: string, change: Change): Promise<Entry> {
  if ('deleted' in change) {
    return { path: change.path, mode: '100644', type: 'blob', sha: null };
  }

  return { path: change.path, mode: change.mode, type: 'blob', sha: await gh.blob(repo, change.base64) };
}

async function pullOf(gh: GithubWrite, { repo, name, existing }: SaveAsk, branch: string): Promise<Pick<Saved, 'pullUrl' | 'pullError'>> {
  try {
    const base = await gh.defaultBranch(repo);

    return { pullUrl: await gh.openPull(repo, { head: branch, base, title: `${COMMIT_TITLE}: ${name}`, body: 'Saved from Feega Cloud.' }), pullError: null };
  } catch {
    const open = (existing?.pullUrl ?? null) || (await gh.findPull(repo, branch).catch(() => null));

    return open ? { pullUrl: open, pullError: null } : { pullUrl: null, pullError: PULL_ERROR };
  }
}

export async function saveWork(gh: GithubWrite, ask: SaveAsk): Promise<SaveResult> {
  if (ask.existing && !ask.existing.branch.startsWith(BRANCH_PREFIX)) {
    return notSaved(SaveOutcome.Failed);
  }
  if (ask.changes.length === 0) {
    return ask.pull && ask.existing ? { outcome: SaveOutcome.Saved, branch: ask.existing.branch, sha: ask.existing.sha, ...(await pullOf(gh, ask, ask.existing.branch)) } : notSaved(SaveOutcome.Nothing);
  }

  const { repo } = ask;
  const parent = ask.existing?.sha ?? ask.baseSha;
  const branch = ask.existing?.branch ?? branchNameOf(ask.name, ask.nowMs);

  try {
    const entries = await Promise.all(ask.changes.map((change) => entryOf(gh, repo, change)));
    const tree = await gh.tree(repo, await gh.baseTree(repo, parent), entries);
    const sha = await gh.commit(repo, { message: `${COMMIT_TITLE}: ${ask.name}`, tree, parent });
    await (ask.existing ? gh.updateRef(repo, branch, sha) : gh.createRef(repo, branch, sha));

    return { outcome: SaveOutcome.Saved, branch, sha, ...(ask.pull ? await pullOf(gh, ask, branch) : { pullUrl: null, pullError: null }) };
  } catch (error) {
    if (error instanceof GithubRefused) {
      return notSavedBy(error);
    }

    return notSaved(SaveOutcome.Failed);
  }
}
