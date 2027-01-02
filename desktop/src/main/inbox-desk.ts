import { randomUUID } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { awayAskOf, awayInboxes, ownInbox, type AwayInboxState, type Computer, type InboxAskMessage, type SharedProject } from '../../../inspect/src/host/peer/inbox-share';
import type { InboxAsk } from '../../../inspect/src/webview/inbox-item';

export type InboxDeskDeps = {
  data?: string;
  email: () => string | null;
  projects: () => SharedProject[];
  act: (project: string, ask: InboxAsk) => void;
  say: (computer: string, message: InboxAskMessage) => void;
  changed: () => void;
};

type Kept = { account: string | null; away: AwayInboxState; taken: string[] };

const FILE = 'inbox.json';
const FILE_MODE = 0o600;
const NOTHING: Kept = { account: null, away: {}, taken: [] };

const readKept = (path: string | null): Kept => {
  if (!path) {
    return NOTHING;
  }
  try {
    return { ...NOTHING, ...(JSON.parse(readFileSync(path, 'utf8')) as Partial<Kept>) };
  } catch {
    return NOTHING;
  }
};

const writeKept = (path: string | null, kept: Kept): void => {
  if (!path) {
    return;
  }
  try {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(kept), { mode: FILE_MODE });
    chmodSync(path, FILE_MODE);
  } catch (error) {
    console.error('the Inbox could not be saved', error);
  }
};

export function inboxDesk({ data, email, projects, act, say, changed }: InboxDeskDeps) {
  const path = data ? join(data, FILE) : null;
  let kept = readKept(path);

  const keep = (part: Partial<Kept>) => {
    kept = { ...kept, ...part };
    writeKept(path, kept);
  };

  const own = ownInbox({ projects, act, saved: kept.taken, save: (taken) => (keep({ taken }), changed()) });
  const away = awayInboxes({ say, changed, saved: kept.away, save: (state) => keep({ away: state }), newId: randomUUID });

  const signedIn = (): boolean => {
    const now = email();
    if (now === null || now === kept.account) {
      return now !== null;
    }
    const before = kept.account;
    keep({ account: now });
    before !== null && away.keepOnly([]);

    return true;
  };

  return {
    rows: own.rows,
    take: own.take,
    hear: (computer: Computer, message: unknown) => void (signedIn() && away.hear(computer, message)),
    keepOnly: (ids: string[]) => void (signedIn() && away.keepOnly(ids)),
    clear: () => away.keepOnly([]),
    ask: (computer: string, text = '') => {
      const asked = awayAskOf(text);
      asked && signedIn() && away.ask(computer, asked.project, asked.ask);
    },
    away: (online: string[]) => (signedIn() ? away.rows(online) : [])
  };
}

export type InboxDesk = ReturnType<typeof inboxDesk>;
