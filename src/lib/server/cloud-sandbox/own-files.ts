import type { BaseEntry } from './collect';
import { Adding } from './copy';
import { GithubRefusal, GithubRefused } from './save-out';
import type { GithubSave } from './github-write';
import { Visibility } from './visibility';

export const OWN_OWNER = 'feega.local';
export const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

const OWN_SWITCH_ENV = 'CLOUD_OWN_PROJECTS';
const SWITCH_ON = '1';

export const ownRepoOf = (projectId: string): string => `${OWN_OWNER}/${projectId}`;

export const isOwnRepo = (repo: string | null | undefined): boolean => Boolean(repo && repo.startsWith(`${OWN_OWNER}/`));

export const addingOf = (repo: string): Adding => (isOwnRepo(repo) ? Adding.Strict : Adding.Loose);

export const ownProjectsOn = (env: Record<string, string | undefined>): boolean => env[OWN_SWITCH_ENV] === SWITCH_ON;

const refuse = async (): Promise<never> => {
  throw new GithubRefused(GithubRefusal.NoWrite);
};

export function ownFilesPort(): GithubSave {
  return {
    defaultBranch: refuse,
    visibility: async () => Visibility.Unknown,
    blob: refuse,
    baseTree: async () => EMPTY_TREE,
    tree: refuse,
    commit: refuse,
    createRef: refuse,
    updateRef: refuse,
    moveRef: refuse,
    advanceRef: refuse,
    isMerged: async () => false,
    deleteRef: async () => undefined,
    findPull: async () => null,
    openPull: refuse,
    matchingRefs: async () => [],
    readBlob: refuse,
    commitInfo: refuse,
    baseEntries: async (): Promise<BaseEntry[]> => []
  };
}
