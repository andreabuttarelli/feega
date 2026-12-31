import { sendMail, type Mailer } from './alert-mail';
import type { SavedStore } from './autosave';
import type { Cleaning } from './clean-saved';
import type { CopyStore } from './copy';
import type { GithubSave } from './github-write';
import { isOwnRepo } from './own-files';

export type CleaningDeps = { saved: SavedStore; copies: CopyStore; github: (orgId: string) => Promise<GithubSave | null>; mailer: Mailer; creatorOf: (projectId: string) => Promise<string | null>; nowMs: () => number };

const NOT_CONNECTED = false;

export function cleaningOf({ saved, copies, github, mailer, creatorOf, nowMs }: CleaningDeps): Cleaning {
  return {
    all: () => saved.list(),
    put: (projectId, value, seen) => saved.put(projectId, value, seen),
    copies,
    nowMs,
    isMerged: async (orgId, repo, sha) => {
      if (isOwnRepo(repo)) {
        return NOT_CONNECTED;
      }

      const gh = await github(orgId);

      return gh ? gh.isMerged(repo, sha) : NOT_CONNECTED;
    },
    removeRef: async (orgId, repo, ref) => {
      if (isOwnRepo(repo)) {
        return;
      }

      await (await github(orgId))?.deleteRef(repo, ref);
    },
    notifyKept: async (projectId, repo, warning) => {
      const userId = await creatorOf(projectId);
      if (userId) {
        await sendMail(mailer, { userId, projectId, repo }, warning.kind, warning.deleteOnMs);
      }
    }
  };
}
