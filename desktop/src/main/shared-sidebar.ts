import { basename } from 'node:path';
import { projectKey } from '../../../inspect/src/host/chats/all-chats';
import type { ComputerLine } from '../../../inspect/src/host/peer/computer-link';
import { computerLines, type ComputerChat, type ComputerList, type ComputerRef } from '../../../inspect/src/host/peer/computer-lines';
import { ChatState, type DeskChat } from '../../../inspect/src/webview/project-menu';
import { RAIL_MERGE, syncedOf, type SyncedRail } from '../../../inspect/src/webview/rail-sync';

export type SharedComputer = ComputerRef & { online?: boolean };

export type SharedRail = { synced: () => SyncedRail; merge: (incoming: SyncedRail) => boolean };

export type SharedSidebarDeps = {
  computers: () => Promise<SharedComputer[] | null>;
  open: (computer: string) => Promise<ComputerLine>;
  rail: SharedRail;
  account?: { email: () => string | null; follow: (listener: () => void) => void };
  changed: () => void;
  now?: () => number;
  later?: (ms: number, run: () => void) => () => void;
};

const REFRESH_MS = 30_000;
const CLOCK_JUMP_MS = 60_000;
const AWAY = 'away:';
const SEPARATOR = ':';

const defaultLater = (ms: number, run: () => void): (() => void) => {
  const timer = setTimeout(run, ms);
  timer.unref?.();

  return () => clearTimeout(timer);
};

const rawChat = (id: string): string => (id.startsWith(AWAY) ? id.split(SEPARATOR).at(-1) ?? id : id);

const awayProject = (id: string): string | null => {
  if (!id.startsWith(AWAY)) {
    return null;
  }
  const parts = id.split(SEPARATOR);

  return parts.length >= 3 ? parts[1]! : null;
};

const faceOf = (value: unknown): DeskChat['face'] => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const look = value as { shape?: unknown; color?: unknown; face?: unknown };
  if (typeof look.shape !== 'string' || typeof look.color !== 'string' || typeof look.face !== 'string') {
    return null;
  }

  return { shape: look.shape, color: look.color, face: look.face };
};

const stateOf = (row: ComputerChat): ChatState => {
  if (row.waiting === true) {
    return ChatState.Waiting;
  }
  if (row.running === true) {
    return ChatState.Working;
  }

  return ChatState.Idle;
};

const updatedOf = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);

const projectNameOf = (row: ComputerChat, free: boolean, cwd: string): string => {
  if (free) {
    return '';
  }
  if (typeof row.projectName === 'string') {
    return row.projectName;
  }
  if (cwd) {
    return basename(cwd);
  }

  return '';
};

export const deskChatOf = (computer: ComputerList, row: ComputerChat): DeskChat | null => {
  if (typeof row.id !== 'string' || row.id.trim() === '') {
    return null;
  }
  const sourceId = row.id;
  const chat = rawChat(sourceId);
  if (!chat) {
    return null;
  }
  const free = row.free === true;
  const cwd = typeof row.cwd === 'string' ? row.cwd : '';
  const key = awayProject(sourceId) ?? (cwd ? projectKey(cwd) : '');
  const projectName = projectNameOf(row, free, cwd);
  const agent = typeof row.agent === 'string' && row.agent !== '' ? row.agent : 'claude';
  const title = typeof row.title === 'string' ? row.title : '';

  return {
    project: key || computer.computer,
    ...(key && { projectKey: key }),
    projectName,
    icon: null,
    chat,
    title,
    ...(typeof row.last === 'string' && { last: row.last }),
    agent,
    slug: typeof row.slug === 'string' ? row.slug : null,
    face: faceOf(row.face),
    ...(typeof row.name === 'string' && { name: row.name }),
    ...(typeof row.author === 'string' && { author: row.author }),
    ...(row.archived === true && { archived: true }),
    ...(row.open === true && { open: true }),
    ...(free && { free: true as const }),
    updatedAt: updatedOf(row.updatedAt),
    state: stateOf(row),
    computer: { id: computer.computer, name: computer.name, online: computer.online }
  };
};

const listRows = (lists: readonly ComputerList[]): DeskChat[] => {
  const seen = new Set<string>();
  const rows: DeskChat[] = [];
  for (const list of lists) {
    for (const row of list.chats) {
      const mapped = deskChatOf(list, row);
      if (!mapped || seen.has(mapped.chat)) {
        continue;
      }
      seen.add(mapped.chat);
      rows.push(mapped);
    }
  }

  return rows;
};

export const mergeRows = (local: readonly DeskChat[], remote: readonly DeskChat[]): DeskChat[] => {
  const seen = new Set(local.map((row) => row.chat));
  const kept: DeskChat[] = [];
  for (const row of remote) {
    if (seen.has(row.chat)) {
      continue;
    }
    seen.add(row.chat);
    kept.push(row);
  }

  return [...local, ...kept];
};

export function sharedSidebar(deps: SharedSidebarDeps) {
  const now = deps.now ?? Date.now;
  const later = deps.later ?? defaultLater;
  let listed: SharedComputer[] = [];
  let turn = 0;
  let stopped = false;
  let refreshTimer: (() => void) | null = null;
  let lastAt = now();
  let lastEmail = deps.account ? deps.account.email() : null;
  let remote: DeskChat[] = [];
  let rowsSig = '[]';

  const onlineList = (): ComputerRef[] => listed.filter((one) => one.online !== false).map(({ id, name }) => ({ id, name }));

  const onLines = (): void => {
    if (stopped) {
      return;
    }
    let dirty = false;
    const lists = lines.all();
    for (const list of lists) {
      const synced = syncedOf(list.rail?.synced);
      if (synced && deps.rail.merge(synced)) {
        dirty = true;
      }
    }
    const next = listRows(lists);
    const sig = JSON.stringify(next);
    if (sig !== rowsSig) {
      rowsSig = sig;
      remote = next;
      dirty = true;
    }
    if (dirty) {
      deps.changed();
    }
  };

  const makeLines = () => computerLines({ computers: onlineList, open: deps.open, now, later, changed: onLines });

  let lines = makeLines();

  const restartLines = (): void => {
    const had = remote.length > 0;
    lines.stop();
    lines = makeLines();
    remote = [];
    rowsSig = '[]';
    if (had && !stopped) {
      deps.changed();
    }
  };

  const refresh = async (): Promise<void> => {
    if (stopped) {
      return;
    }
    const mine = ++turn;
    const found = await deps.computers().catch(() => null);
    if (stopped || mine !== turn) {
      return;
    }
    if (deps.account) {
      const email = deps.account.email();
      if (email !== lastEmail) {
        lastEmail = email;
        restartLines();
      }
    }
    const signedOut = Boolean(deps.account) && lastEmail === null;
    if (signedOut) {
      listed = [];
    }
    if (!signedOut && found !== null) {
      listed = found;
    }
    lines.sync();
  };

  const tick = (): void => {
    if (stopped) {
      return;
    }
    const at = now();
    const jumped = at - lastAt >= CLOCK_JUMP_MS;
    lastAt = at;
    schedule();
    if (jumped) {
      void refresh();
      return;
    }
    void refresh();
  };

  const schedule = (): void => {
    refreshTimer = later(REFRESH_MS, () => {
      refreshTimer = null;
      tick();
    });
  };

  const receive = (incoming: unknown): boolean => {
    if (stopped) {
      return false;
    }
    const synced = syncedOf(incoming);
    if (!synced) {
      return false;
    }
    if (!deps.rail.merge(synced)) {
      return false;
    }
    deps.changed();

    return true;
  };

  const sendRail = (synced: SyncedRail = deps.rail.synced()): boolean => {
    if (stopped) {
      return false;
    }
    const ids = new Set<string>();
    for (const one of listed) {
      if (one.online !== false) {
        ids.add(one.id);
      }
    }
    for (const one of lines.all()) {
      if (one.online) {
        ids.add(one.computer);
      }
    }
    let sent = false;
    for (const id of ids) {
      if (lines.say(id, { kind: RAIL_MERGE, synced })) {
        sent = true;
      }
    }

    return sent;
  };

  const stop = (): void => {
    stopped = true;
    refreshTimer?.();
    refreshTimer = null;
    lines.stop();
  };

  deps.account?.follow(() => void refresh());
  schedule();

  return {
    refresh,
    rows: (): DeskChat[] => remote,
    chats: (local: readonly DeskChat[]): DeskChat[] => mergeRows(local, remote),
    receive,
    sendRail,
    lists: (): ComputerList[] => lines.all(),
    stop
  };
}

export type SharedSidebar = ReturnType<typeof sharedSidebar>;
