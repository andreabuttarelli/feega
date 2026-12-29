import type { BaseEntry } from './collect';
import { CARRY_REF_PREFIX } from '../../../../packages/carry-on/src/ref';
import { Visibility } from './visibility';
import { AUTOSAVE_REF_PREFIX, GithubRefusal, GithubRefused, type Entry, type GithubWrite } from './save-out';

type Options = { token: () => Promise<string>; send?: typeof fetch };

export type RefAt = { ref: string; sha: string };

export type CommitInfo = { atMs: number; parent: string | null };

export type GithubSave = GithubWrite & {
  baseEntries: (repo: string, commit: string) => Promise<BaseEntry[]>;
  visibility?: (repo: string) => Promise<Visibility>;
  matchingRefs?: (repo: string, prefix: string) => Promise<RefAt[]>;
  commitInfo?: (repo: string, sha: string) => Promise<CommitInfo>;
  readBlob?: (repo: string, sha: string) => Promise<string>;
  advanceRef?: (repo: string, ref: string, from: string | null, sha: string) => Promise<void>;
};

enum Http {
  Forbidden = 403,
  NotFound = 404,
  Unprocessable = 422
}

const API = 'https://api.github.com';
const HEADERS = { accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'content-type': 'application/json' };
const CREATES_ON = [GithubRefusal.NoWrite, GithubRefusal.Missing];
const PROTECTED = /protect/i;
const EXISTS = /already exists/i;
const MISSING = /does not exist/i;
const NOT_FAST_FORWARD = /fast forward/i;
const OUR_REF_PREFIXES = [AUTOSAVE_REF_PREFIX, CARRY_REF_PREFIX];

const isOurRef = (ref: string): boolean => OUR_REF_PREFIXES.some((prefix) => ref.startsWith(prefix));

type Rule = { when: (status: number, message: string) => boolean; refusal: GithubRefusal };

const RULES: Rule[] = [
  { when: (_status, message) => PROTECTED.test(message), refusal: GithubRefusal.Protected },
  { when: (_status, message) => NOT_FAST_FORWARD.test(message), refusal: GithubRefusal.Moved },
  { when: (status, message) => status === Http.Unprocessable && EXISTS.test(message), refusal: GithubRefusal.Exists },
  { when: (status, message) => status === Http.Unprocessable && MISSING.test(message), refusal: GithubRefusal.Missing },
  { when: (status) => status === Http.Forbidden || status === Http.NotFound, refusal: GithubRefusal.NoWrite }
];

export const refusalOf = (status: number, message: string): GithubRefusal => RULES.find((rule) => rule.when(status, message))?.refusal ?? GithubRefusal.Other;

export function githubWrite({ token, send = fetch }: Options): GithubSave {
  async function call(method: string, path: string, body?: object): Promise<Record<string, any>> {
    const response = await send(`${API}${path}`, { method, headers: { ...HEADERS, authorization: `Bearer ${await token()}` }, ...(body && { body: JSON.stringify(body) }) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new GithubRefused(refusalOf(response.status, String(payload?.message ?? '')), response.status);
    }

    return payload;
  }

  return {
    defaultBranch: async (repo) => (await call('GET', `/repos/${repo}`)).default_branch,
    visibility: async (repo) => {
      try {
        return (await call('GET', `/repos/${repo}`)).private === true ? Visibility.Private : Visibility.Public;
      } catch {
        return Visibility.Unknown;
      }
    },
    blob: async (repo, base64) => (await call('POST', `/repos/${repo}/git/blobs`, { content: base64, encoding: 'base64' })).sha,
    baseTree: async (repo, commit) => (await call('GET', `/repos/${repo}/git/commits/${commit}`)).tree.sha,
    tree: async (repo, base, entries: Entry[]) => (await call('POST', `/repos/${repo}/git/trees`, { base_tree: base, tree: entries })).sha,
    commit: async (repo, made) => (await call('POST', `/repos/${repo}/git/commits`, { message: made.message, tree: made.tree, parents: [made.parent] })).sha,
    createRef: async (repo, branch, sha) => void (await call('POST', `/repos/${repo}/git/refs`, { ref: `refs/heads/${branch}`, sha })),
    updateRef: async (repo, branch, sha) => void (await call('PATCH', `/repos/${repo}/git/refs/heads/${branch}`, { sha, force: false })),
    moveRef: async (repo, ref, sha) => {
      if (!isOurRef(ref)) {
        throw new GithubRefused(GithubRefusal.Other);
      }

      try {
        await call('PATCH', `/repos/${repo}/git/${ref}`, { sha, force: true });
      } catch (error) {
        if (!(error instanceof GithubRefused) || !CREATES_ON.includes(error.refusal)) {
          throw error;
        }
        await call('POST', `/repos/${repo}/git/refs`, { ref, sha });
      }
    },
    advanceRef: async (repo, ref, from, sha) => {
      if (!isOurRef(ref)) {
        throw new GithubRefused(GithubRefusal.Other);
      }

      await (from === null ? call('POST', `/repos/${repo}/git/refs`, { ref, sha }) : call('PATCH', `/repos/${repo}/git/${ref}`, { sha, force: false }));
    },
    isMerged: async (repo, sha) => {
      const base = (await call('GET', `/repos/${repo}`)).default_branch;
      const { status } = await call('GET', `/repos/${repo}/compare/${base}...${sha}`);

      return status === 'behind' || status === 'identical';
    },
    deleteRef: async (repo, ref) => {
      if (!isOurRef(ref)) {
        throw new GithubRefused(GithubRefusal.Other);
      }

      await call('DELETE', `/repos/${repo}/git/${ref}`);
    },
    findPull: async (repo, head) => {
      const owner = repo.split('/')[0];
      const open = await call('GET', `/repos/${repo}/pulls?state=open&head=${encodeURIComponent(`${owner}:${head}`)}`);

      return (open as unknown as { html_url: string }[])[0]?.html_url ?? null;
    },
    openPull: async (repo, pull) => (await call('POST', `/repos/${repo}/pulls`, pull)).html_url,
    matchingRefs: async (repo, prefix) => {
      const found = await call('GET', `/repos/${repo}/git/matching-refs/${prefix.replace(/^refs\//, '')}`);

      return (found as unknown as { ref: string; object: { sha: string } }[]).map((entry) => ({ ref: entry.ref, sha: entry.object.sha }));
    },
    readBlob: async (repo, sha) => String((await call('GET', `/repos/${repo}/git/blobs/${sha}`)).content).replace(/\n/g, ''),
    commitInfo: async (repo, sha) => {
      const commit = await call('GET', `/repos/${repo}/git/commits/${sha}`);

      return { atMs: Date.parse(commit.committer.date), parent: commit.parents?.[0]?.sha ?? null };
    },
    baseEntries: async (repo, commit) => {
      const listed = await call('GET', `/repos/${repo}/git/trees/${commit}?recursive=1`);
      if (listed.truncated) {
        throw new GithubRefused(GithubRefusal.Other);
      }

      return listed.tree.filter((entry: { type: string }) => entry.type === 'blob').map((entry: BaseEntry) => ({ path: entry.path, mode: entry.mode, sha: entry.sha, size: entry.size }));
    }
  };
}
