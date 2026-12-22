import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { feegaHome } from './feega-home';

export const CHANGELOG_URL = 'https://www.feega.app/changelog';
export const NPM_LATEST_URL = 'https://registry.npmjs.org/feega/latest';

const HIGHLIGHTS = 3;
const CHECK_EVERY_MS = 86_400_000;
const GLOBAL_KEY = 'feegaInspect.notices';
const NOTICES_FILE = join('.config', 'feega', 'notices.json');

export enum EmailAsk {
  Done = 'done'
}

export type ChangelogItem = { date: string; title: string; items: string[] };

export type WhatsNew = { version: string; highlights: string[]; url: string };

export type NoticeState = { seen?: string; email?: EmailAsk; checked?: { at: number; latest: string | null } };

export type NoticeStore = { read: () => Promise<NoticeState>; write: (state: NoticeState) => Promise<unknown> };

export type NoticeHost = { store: NoticeStore; entries: () => ChangelogItem[]; fetchLatest?: () => Promise<string | null>; updateHow?: string; subscribe?: (email: string) => Promise<unknown> };

export type Notices = { whatsNew: WhatsNew | null; update: string | null; askEmail: boolean };

const parts = (version: string) => version.split('-')[0].split('.').map(Number);

export function newer(a: string, b: string): boolean {
  const [x, y] = [parts(a), parts(b)];

  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0);
    if (diff !== 0) {
      return diff > 0;
    }
  }

  return false;
}

const whatsNewOf = (running: string, seen: string | undefined, entries: ChangelogItem[]): WhatsNew | null => {
  if (!seen || !newer(running, seen)) {
    return null;
  }

  return { version: running, highlights: entries.slice(0, HIGHLIGHTS).map((entry) => entry.title), url: CHANGELOG_URL };
};

const latestOf = async (host: NoticeHost, state: NoticeState, now: number): Promise<NoticeState['checked']> => {
  if (!host.fetchLatest) {
    return state.checked;
  }
  if (state.checked && now - state.checked.at < CHECK_EVERY_MS) {
    return state.checked;
  }

  try {
    return { at: now, latest: await host.fetchLatest() };
  } catch {
    return { at: now, latest: null };
  }
};

export async function noticesFor(host: NoticeHost, running: string, now: number): Promise<Notices> {
  const state = await host.store.read();
  const checked = await latestOf(host, state, now);
  const latest = checked?.latest;

  await host.store.write({ ...state, seen: state.seen && newer(state.seen, running) ? state.seen : running, checked });

  return {
    whatsNew: whatsNewOf(running, state.seen, host.entries()),
    update: latest && newer(latest, running) ? latest : null,
    askEmail: state.email !== EmailAsk.Done
  };
}

export async function answerEmail(store: NoticeStore) {
  await store.write({ ...(await store.read()), email: EmailAsk.Done });
}

export const subscribeAt = (base: string, send: typeof fetch = fetch) => async (email: string) =>
  send(`${base}/api/v1/updates/subscribe`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) });

const NPM_TIMEOUT_MS = 5000;

export const npmLatest = (send: typeof fetch = fetch, timeoutMs = NPM_TIMEOUT_MS) => async () => {
  const res = await send(NPM_LATEST_URL, { signal: AbortSignal.timeout(timeoutMs) });

  return res.ok ? (((await res.json()) as { version?: string }).version ?? null) : null;
};

export const changelogFile = (path: string) => (): ChangelogItem[] => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return [];
  }
};

export const memoryNoticeStore = (initial: NoticeState = {}): NoticeStore => {
  let state = initial;
  return { read: async () => state, write: async (next) => void (state = next) };
};

export const globalStateNoticeStore = (state: { get: (key: string) => unknown; update: (key: string, value: unknown) => PromiseLike<unknown> }): NoticeStore => ({
  read: async () => (state.get(GLOBAL_KEY) as NoticeState | undefined) ?? {},
  write: (next) => Promise.resolve(state.update(GLOBAL_KEY, next))
});

export const fileNoticeStore = (path: string = join(feegaHome(), NOTICES_FILE)): NoticeStore => ({
  read: async () => {
    try {
      return JSON.parse(readFileSync(path, 'utf8'));
    } catch {
      return {};
    }
  },
  write: async (next) => {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, JSON.stringify(next));
  }
});
