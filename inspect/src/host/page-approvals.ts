import { mkdirSync, readFileSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export const PAGE_APPROVALS_FILE = 'page-approvals.json';
export const APPROVALS_MAX = 200;

const FILE_VERSION = 1;
const TEMP_SUFFIX = '.tmp';

export enum ApprovalState {
  Approved = 'approved',
  Review = 'review'
}

export type ApprovalView = { route: string; state: ApprovalState; by: string; at: string; changed: string[] };

type Fingerprint = Record<string, string>;

type Stored = { route: string; file: string; userId: string; by: string; at: string; files: Fingerprint };

function loaded(file: string | undefined): Stored[] {
  if (!file) {
    return [];
  }
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as { v?: number; approvals?: Stored[] };

    return raw.v === FILE_VERSION && Array.isArray(raw.approvals) ? raw.approvals.slice(0, APPROVALS_MAX) : [];
  } catch {
    return [];
  }
}

const changedFiles = (was: Fingerprint, now: Fingerprint): string[] => [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((name) => was[name] !== now[name]).sort();

export function pageApprovals({ now, file, fingerprint }: { now: () => number; file?: string; fingerprint: (file: string) => Promise<Fingerprint> }) {
  let kept = loaded(file);
  let writing: Promise<unknown> = Promise.resolve();

  function save() {
    if (!file) {
      return;
    }
    const text = JSON.stringify({ v: FILE_VERSION, approvals: kept });
    const temp = `${file}${TEMP_SUFFIX}`;
    writing = writing
      .then(async () => {
        mkdirSync(dirname(file), { recursive: true });
        await writeFile(temp, text);
        await rename(temp, file);
      })
      .catch(() => undefined);
  }

  return {
    flush: () => writing,

    async approve(userId: string, by: string, route: string, file: string): Promise<void> {
      const files = await fingerprint(file);
      kept = [...kept.filter((one) => one.route !== route), { route, file, userId, by, at: new Date(now()).toISOString(), files }].slice(-APPROVALS_MAX);
      save();
    },

    async withdraw(userId: string, route: string): Promise<boolean> {
      const found = kept.find((one) => one.route === route);
      if (!found || found.userId !== userId) {
        return false;
      }
      kept = kept.filter((one) => one !== found);
      save();

      return true;
    },

    async list(): Promise<ApprovalView[]> {
      return Promise.all(
        kept.map(async (one) => {
          const changed = changedFiles(one.files, await fingerprint(one.file));

          return { route: one.route, state: changed.length > 0 ? ApprovalState.Review : ApprovalState.Approved, by: one.by, at: one.at, changed };
        })
      );
    }
  };
}

export type PageApprovals = ReturnType<typeof pageApprovals>;
