import { Visibility } from '../visibility';
import { GithubRefusal, GithubRefused, type GithubWrite } from '../save-out';

type Commit = { message: string; tree: string; parent: string };

export type FakeGithub = GithubWrite & {
  visibility: (repo: string) => Promise<Visibility>;
  blobs: Map<string, string>;
  trees: { base: string; entries: unknown[] }[];
  commits: Commit[];
  refs: Map<string, string>;
  pulls: { head: string; base: string; title: string }[];
  forced: number;
  moves: string[];
  merged: Set<string>;
  deleted: string[];
  refuse: { create?: GithubRefusal; update?: GithubRefusal; pull?: GithubRefusal; move?: GithubRefusal };
  protectedBranches: Set<string>;
};

export function fakeGithub(defaultBranch = 'main'): FakeGithub {
  const fake: FakeGithub = {
    blobs: new Map(),
    trees: [],
    commits: [],
    refs: new Map(),
    pulls: [],
    forced: 0,
    refuse: {},
    protectedBranches: new Set(),
    visibility: async () => Visibility.Private,
    defaultBranch: async () => defaultBranch,
    blob: async (_repo, base64) => {
      const sha = `blob${fake.blobs.size}`;
      fake.blobs.set(sha, base64);

      return sha;
    },
    baseTree: async (_repo, commit) => `tree-of-${commit}`,
    tree: async (_repo, base, entries) => (fake.trees.push({ base, entries }), `tree${fake.trees.length}`),
    commit: async (_repo, made) => (fake.commits.push(made), `c0de${String(fake.commits.length).padStart(4, "0")}`),
    createRef: async (_repo, branch, sha) => {
      if (fake.refuse.create) {
        throw new GithubRefused(fake.refuse.create);
      }
      if (fake.refs.has(branch)) {
        throw new GithubRefused(GithubRefusal.Exists);
      }
      fake.refs.set(branch, sha);
    },
    updateRef: async (_repo, branch, sha) => {
      if (fake.refuse.update) {
        throw new GithubRefused(fake.refuse.update);
      }
      fake.refs.set(branch, sha);
    },
    moves: [],
    merged: new Set(),
    deleted: [],
    isMerged: async (_repo, sha) => fake.merged.has(sha),
    deleteRef: async (_repo, ref) => void (fake.refs.delete(ref), fake.deleted.push(ref)),
    moveRef: async (_repo, ref, sha) => {
      if (fake.refuse.move) {
        throw new GithubRefused(fake.refuse.move);
      }
      fake.refs.set(ref, sha);
      fake.moves.push(ref);
    },
    findPull: async (_repo, head) => {
      const index = fake.pulls.findIndex((pull) => pull.head === head);

      return index < 0 ? null : `https://github.com/acme/site/pull/${index + 1}`;
    },
    openPull: async (_repo, pull) => {
      if (fake.refuse.pull) {
        throw new GithubRefused(fake.refuse.pull);
      }
      if (fake.pulls.some((open) => open.head === pull.head)) {
        throw new GithubRefused(GithubRefusal.Other);
      }
      fake.pulls.push(pull);

      return `https://github.com/acme/site/pull/${fake.pulls.length}`;
    }
  };

  return fake;
}
