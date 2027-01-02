import { LinkFailure, type ComputerLine } from './computer-link';
import type { SyncedRail } from '../../webview/rail-sync';

export type ComputerWire = { kind?: string; [field: string]: unknown };

export type ComputerRef = { id: string; name: string };

export type ComputerChat = { id?: unknown; [field: string]: unknown };

export type ComputerRail = { groups: { id: string; name: string | null; chats: string[] }[]; pins: string[]; synced?: SyncedRail };

export type ComputerList = { computer: string; name: string; chats: ComputerChat[]; rail: ComputerRail | undefined; at: number; online: boolean };

export type ComputerLinesDeps = {
  computers: () => ComputerRef[];
  open: (computer: string) => Promise<ComputerLine>;
  now: () => number;
  later: (ms: number, run: () => void) => () => void;
  changed: () => void;
};

type Entry = {
  computer: string;
  name: string;
  wanted: boolean;
  wasListed: boolean;
  line: ComputerLine | null;
  opening: boolean;
  known: ComputerList | null;
  retryIndex: number;
  retry: (() => void) | null;
  beat: (() => void) | null;
  heardAt: number;
  refused: boolean;
};

enum Retry {
  AtOnce = 'at-once',
  AfterDelay = 'after-delay'
}

export const HEARTBEAT_MS = 15_000;
export const SILENT_DROP_MS = 45_000;
const CLOCK_JUMP_MS = 60_000;
const RETRY_MS = [1_000, 2_000, 5_000, 10_000, 30_000];
const AI_LIST = 'ai-list';
const AI_CHATS = 'ai-chats';
const PHONE_PING = 'phone-ping';

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const refused = (error: unknown): boolean =>
  error === LinkFailure.Refused ||
  (typeof error === 'object' && error !== null && (error as { failure?: unknown }).failure === LinkFailure.Refused) ||
  (error instanceof Error && error.message === LinkFailure.Refused);

export function computerLines({ computers, open, now, later, changed }: ComputerLinesDeps) {
  const entries = new Map<string, Entry>();
  const listeners = new Map<string, Set<(message: ComputerWire) => void>>();
  let stopped = false;
  let lastNow = now();

  const readNow = () => {
    const at = now();
    const jumped = at - lastNow >= CLOCK_JUMP_MS;
    lastNow = at;

    return { at, jumped };
  };

  const offline = (entry: Entry) => {
    if (!entry.known?.online) {
      return;
    }
    entry.known = { ...entry.known, online: false };
    changed();
  };

  const stopBeat = (entry: Entry) => {
    entry.beat?.();
    entry.beat = null;
  };

  const stopRetry = (entry: Entry) => {
    entry.retry?.();
    entry.retry = null;
  };

  const sayOn = (line: ComputerLine, message: ComputerWire): boolean => {
    try {
      line.say(message);

      return true;
    } catch {
      return false;
    }
  };

  const tell = (entry: Entry, message: ComputerWire) => {
    listeners.get(entry.computer)?.forEach((listener) => listener(message));
  };

  const takeList = (entry: Entry, message: ComputerWire, at: number) => {
    const listed = Array.isArray(message.chats) ? (message.chats as ComputerChat[]) : [];
    const draft = message.draft && typeof message.draft === 'object' && !Array.isArray(message.draft) ? [{ ...(message.draft as ComputerChat), open: true }] : [];
    const chats = [...listed, ...draft];
    const rail = message.rail as ComputerRail | undefined;
    const known = entry.known;
    if (known?.online && known.computer === entry.computer && known.name === entry.name && same(known.chats, chats) && same(known.rail, rail)) {
      entry.known = { ...known, at };
      return;
    }
    entry.known = { computer: entry.computer, name: entry.name, chats, rail, at, online: true };
    changed();
  };

  const heardOn = (entry: Entry, line: ComputerLine, message: ComputerWire) => {
    if (entry.line !== line) {
      return;
    }
    const { at } = readNow();
    entry.heardAt = at;
    tell(entry, message);
    if (message.kind === AI_CHATS) {
      takeList(entry, message, at);
    }
  };

  const beatNext = (entry: Entry, line: ComputerLine) => {
    const dueAt = readNow().at + HEARTBEAT_MS;
    entry.beat = later(HEARTBEAT_MS, () => {
      entry.beat = null;
      if (entry.line !== line || stopped) {
        return;
      }
      const { at, jumped: clockJumped } = readNow();
      const jumped = clockJumped || at - dueAt >= CLOCK_JUMP_MS;
      if (jumped || at - entry.heardAt >= SILENT_DROP_MS) {
        dropLine(entry, line, null, jumped ? Retry.AtOnce : Retry.AfterDelay);
        return;
      }
      if (!sayOn(line, { kind: PHONE_PING })) {
        dropLine(entry, line, LinkFailure.Unreachable, Retry.AfterDelay);
        return;
      }
      beatNext(entry, line);
    });
  };

  const scheduleRetry = (entry: Entry) => {
    if (stopped || !entry.wanted || entry.retry || entry.opening || entry.line) {
      return;
    }
    const ms = RETRY_MS[Math.min(entry.retryIndex, RETRY_MS.length - 1)];
    entry.retryIndex += 1;
    const dueAt = readNow().at + ms;
    entry.retry = later(ms, () => {
      entry.retry = null;
      if (stopped || !entry.wanted) {
        return;
      }
      const { at, jumped } = readNow();
      if (jumped || at - dueAt >= CLOCK_JUMP_MS) {
        entry.retryIndex = 0;
      }
      openLine(entry);
    });
  };

  const recover = (entry: Entry, failure: LinkFailure | null, retry: Retry) => {
    offline(entry);
    if (stopped || !entry.wanted) {
      return;
    }
    if (failure === LinkFailure.Refused) {
      entry.refused = true;
      return;
    }
    entry.refused = false;
    if (retry === Retry.AtOnce) {
      entry.retryIndex = 0;
      stopRetry(entry);
      openLine(entry);
      return;
    }
    scheduleRetry(entry);
  };

  const dropLine = (entry: Entry, line: ComputerLine, failure: LinkFailure | null, retry: Retry) => {
    if (entry.line !== line) {
      return;
    }
    entry.line = null;
    stopBeat(entry);
    line.close();
    recover(entry, failure, retry);
  };

  const lineEnded = (entry: Entry, line: ComputerLine) => {
    if (entry.line !== line) {
      return;
    }
    entry.line = null;
    stopBeat(entry);
    const { jumped } = readNow();
    recover(entry, null, jumped ? Retry.AtOnce : Retry.AfterDelay);
  };

  const connected = (entry: Entry, line: ComputerLine) => {
    entry.line = line;
    entry.retryIndex = 0;
    entry.refused = false;
    entry.heardAt = readNow().at;
    line.heard((message) => heardOn(entry, line, message));
    void line.ended.then(
      () => lineEnded(entry, line),
      () => lineEnded(entry, line)
    );
    if (!sayOn(line, { kind: AI_LIST })) {
      dropLine(entry, line, LinkFailure.Unreachable, Retry.AfterDelay);
      return;
    }
    beatNext(entry, line);
  };

  const openLine = (entry: Entry) => {
    if (stopped || !entry.wanted || entry.line || entry.opening) {
      return;
    }
    stopRetry(entry);
    entry.opening = true;
    void Promise.resolve()
      .then(() => open(entry.computer))
      .then(
        (line) => {
          entry.opening = false;
          if (stopped || !entry.wanted || entries.get(entry.computer) !== entry) {
            line.close();
            return;
          }
          connected(entry, line);
        },
        (error) => {
          entry.opening = false;
          if (stopped || !entry.wanted) {
            return;
          }
          recover(entry, refused(error) ? LinkFailure.Refused : null, Retry.AfterDelay);
        }
      );
  };

  const rename = (entry: Entry, name: string) => {
    if (entry.name === name) {
      return;
    }
    entry.name = name;
    if (!entry.known) {
      return;
    }
    entry.known = { ...entry.known, name };
    changed();
  };

  const sync = () => {
    if (stopped) {
      return;
    }
    const { jumped } = readNow();
    const listed = computers();
    const byId = new Map(listed.map((each) => [each.id, each]));
    [...entries.values()].forEach((entry) => {
      const found = byId.get(entry.computer);
      if (!found) {
        entry.wanted = false;
        entry.wasListed = false;
        stopRetry(entry);
        if (entry.line) {
          dropLine(entry, entry.line, null, Retry.AfterDelay);
        }
        return;
      }
      byId.delete(entry.computer);
      const came = !entry.wasListed;
      entry.wasListed = true;
      entry.wanted = true;
      rename(entry, found.name);
      if (jumped) {
        entry.retryIndex = 0;
        entry.refused = false;
        stopRetry(entry);
        if (entry.line) {
          dropLine(entry, entry.line, null, Retry.AtOnce);
          return;
        }
        openLine(entry);
        return;
      }
      if (came) {
        entry.retryIndex = 0;
        entry.refused = false;
        stopRetry(entry);
        openLine(entry);
        return;
      }
      if (entry.refused) {
        entry.refused = false;
        entry.retryIndex = 0;
        openLine(entry);
      }
    });
    byId.forEach((each) => {
      const entry: Entry = { computer: each.id, name: each.name, wanted: true, wasListed: true, line: null, opening: false, known: null, retryIndex: 0, retry: null, beat: null, heardAt: 0, refused: false };
      entries.set(each.id, entry);
      openLine(entry);
    });
  };

  const all = (): ComputerList[] => [...entries.values()].flatMap((entry) => (entry.known ? [entry.known] : []));

  const say = (computer: string, message: ComputerWire): boolean => {
    const line = entries.get(computer)?.line;
    if (!line) {
      return false;
    }

    return sayOn(line, message);
  };

  const hear = (computer: string, listener: (message: ComputerWire) => void) => {
    if (stopped) {
      return () => undefined;
    }
    const set = listeners.get(computer) ?? new Set<(message: ComputerWire) => void>();
    set.add(listener);
    listeners.set(computer, set);

    return () => {
      set.delete(listener);
      if (!set.size) {
        listeners.delete(computer);
      }
    };
  };

  const stop = () => {
    stopped = true;
    entries.forEach((entry) => {
      stopBeat(entry);
      stopRetry(entry);
      const line = entry.line;
      entry.line = null;
      line?.close();
    });
    entries.clear();
    listeners.clear();
  };

  return { sync, all, say, hear, stop };
}
