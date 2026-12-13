export type Content = Buffer | null;

export type FileWrite = { path: string; content: Content };

export type RepoState = { branch: string | null; head: string | null };

export type SessionRepo = {
  state: () => Promise<RepoState | null>;
  committed: (path: string, rev: string) => Promise<Content>;
  working: (path: string) => Promise<Content>;
  staged: (paths: string[]) => Promise<string[]>;
  ignored: (paths: string[]) => Promise<string[]>;
  has: (rev: string) => Promise<boolean>;
  checkpoint: (ref: string, parent: string | null, files: FileWrite[], message: string) => Promise<string>;
  publish: (files: FileWrite[], message: string) => Promise<string>;
};
