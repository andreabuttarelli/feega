import { basename } from 'node:path';
import { projectSync, SyncSurface, type PresenceBody, type ProjectFacts } from '../../../packages/project-sync/src/sync';
import { CloudError } from './cloud-api';
import { repoOf, type Git } from './review-link';

export type ProjectsApi = {
  projectSeen: (facts: ProjectFacts) => Promise<{ id: string }>;
  projectPresence: (id: string, body: PresenceBody) => Promise<unknown>;
  cloudNewer?: (id: string) => Promise<{ newer: boolean; rev: string | null; path?: string }>;
  sandboxUrl?: (id: string) => string;
};

export type ProjectsSyncDeps = {
  api: ProjectsApi | undefined;
  signedIn: () => Promise<boolean>;
  facts: () => Promise<ProjectFacts | null>;
  device: string;
  intervalMs?: number;
  onSeen?: (id: string) => void;
};

const HTTP_NOT_FOUND = 404;
const DEFAULT_DEVICE = 'Computer';
const LOCAL_SUFFIX = /\.local$/i;
const WORD_SEPARATORS = /[-_]+/g;

export const deviceNameOf = (hostname: string): string => hostname.replace(LOCAL_SUFFIX, '').replace(WORD_SEPARATORS, ' ').trim() || DEFAULT_DEVICE;

const lineOf = async (git: Git, args: string[], cwd: string): Promise<string> => (await git(args, cwd).catch(() => '')).trim();

export async function factsOf(git: Git, workspace: string, framework: string | null): Promise<ProjectFacts> {
  const remote = await lineOf(git, ['remote', 'get-url', 'origin'], workspace);
  const branch = await lineOf(git, ['rev-parse', '--abbrev-ref', 'HEAD'], workspace);

  return { name: basename(workspace), framework, repo: repoOf(remote), branch: branch || null };
}

const isGone = (failure: unknown): boolean => failure instanceof CloudError && failure.status === HTTP_NOT_FOUND;

export const projectsSync = ({ api, onSeen, ...rest }: ProjectsSyncDeps) =>
  projectSync({
    ...rest,
    api: api && {
      seen: async (facts) => {
        const result = await api.projectSeen(facts);
        if (facts.repo) {
          onSeen?.(result.id);
        }

        return result;
      },
      presence: api.projectPresence
    },
    surface: SyncSurface.Local,
    isGone
  });
