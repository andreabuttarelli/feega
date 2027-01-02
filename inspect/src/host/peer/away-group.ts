import { randomUUID } from 'node:crypto';
import { hostname } from 'node:os';
import { join } from 'node:path';
import { feegaHome } from '../feega-home';
import { GroupCall, type GroupAway, type Member } from '../ai/group-messages';
import { openComputerLine, type ComputerLine } from './computer-link';
import { GROUP_ANSWER, GROUP_CALL, GROUP_REFUSED } from './group-calls';
import { PHONE_PING, watchLine, type LineWatch } from './line-watch';

export const GROUP_OFFLINE = 'its computer is off';
export const AWAY_LIST_MS = 15_000;
export const AWAY_IDLE_MS = 60_000;
export const AWAY_OFF_MS = 60_000;

const HOSTS_PATH = '/api/v1/hosts';
const LINK_KEYS_FILE = 'computer-links.json';
const LIST_WAIT_MS = 10_000;
const RETRY_MS = 1000;
const MAX_NAME = 200;

export type AwayComputer = { id: string; name: string };

export type AwayGroupDeps = {
  base: string;
  token: () => Promise<string | null>;
  ownId: string | (() => Promise<string | null>);
  name?: string;
  keys?: string;
  fetch?: typeof fetch;
  open?: (computer: string) => Promise<ComputerLine>;
  now?: () => number;
  later?: (ms: number, run: () => void) => () => void;
  listMs?: number;
  idleMs?: number;
  offMs?: number;
  retryMs?: number;
};

type Machine = { id?: unknown; name?: unknown; kind?: unknown; online?: unknown; isOwner?: unknown; paired?: unknown };

type Box = { computer: string; line: ComputerLine | null; opening: Promise<ComputerLine> | null; watch: LineWatch | null; idle: (() => void) | null; active: number };

enum Round {
  Answer = 'answer',
  Refused = 'refused',
  Lost = 'lost'
}

type RoundReply = { how: Round.Answer; body: unknown } | { how: Round.Refused } | { how: Round.Lost };

const computerOf = (raw: Machine, own: string | null): AwayComputer | null => {
  if (raw.isOwner !== true || raw.kind !== 'own' || raw.paired !== true || raw.online !== true) {
    return null;
  }
  if (typeof raw.id !== 'string' || raw.id === '' || raw.id === own) {
    return null;
  }
  const name = typeof raw.name === 'string' && raw.name !== '' ? raw.name : raw.id;

  return { id: raw.id, name: name.slice(0, MAX_NAME) };
};

export function awayGroup(deps: AwayGroupDeps): GroupAway & { close: () => void } {
  const base = deps.base.replace(/\/+$/, '');
  const send = deps.fetch ?? fetch;
  const now = deps.now ?? Date.now;
  const later = deps.later ?? ((ms: number, run: () => void) => {
    const timer = setTimeout(run, ms);
    timer.unref?.();

    return () => clearTimeout(timer);
  });
  const listMs = deps.listMs ?? AWAY_LIST_MS;
  const idleMs = deps.idleMs ?? AWAY_IDLE_MS;
  const offMs = deps.offMs ?? AWAY_OFF_MS;
  const retryMs = deps.retryMs ?? RETRY_MS;
  const keys = deps.keys ?? join(feegaHome(), LINK_KEYS_FILE);
  const name = deps.name ?? hostname();
  const open = deps.open ?? ((computer: string) => openComputerLine(computer, null, { base, token: deps.token, name, keys, fetch: send }));

  const boxes = new Map<string, Box>();
  const where = new Map<string, string>();
  const wakes = new Set<() => void>();
  let listed: AwayComputer[] | null = null;
  let listedAt = -Infinity;
  let listing: Promise<AwayComputer[]> | null = null;
  let closed = false;

  const wait = (ms: number) =>
    new Promise<void>((resolve) => {
      const wake = () => {
        wakes.delete(wake);
        resolve();
      };
      wakes.add(wake);
      later(ms, wake);
    });

  async function readMachines(): Promise<AwayComputer[]> {
    const bearer = await deps.token().catch(() => null);
    if (!bearer) {
      listed = listed ?? [];
      listedAt = now();

      return listed;
    }
    try {
      const reply = await send(`${base}${HOSTS_PATH}`, { headers: { authorization: `Bearer ${bearer}` }, signal: AbortSignal.timeout(LIST_WAIT_MS) });
      if (!reply.ok) {
        listed = listed ?? [];
        listedAt = now();

        return listed;
      }
      const body = (await reply.json()) as { machines?: unknown };
      const own = typeof deps.ownId === 'function' ? await deps.ownId().catch(() => null) : deps.ownId;
      const rows = Array.isArray(body.machines) ? (body.machines as Machine[]) : [];
      listed = rows.flatMap((each) => computerOf(each, own) ?? []);
      listedAt = now();

      return listed;
    } catch {
      listed = listed ?? [];
      listedAt = now();

      return listed;
    }
  }

  async function online(): Promise<AwayComputer[]> {
    if (listed && now() - listedAt < listMs) {
      return listed;
    }
    if (listing) {
      return listing;
    }
    listing = readMachines();
    try {
      return await listing;
    } finally {
      listing = null;
    }
  }

  const boxOf = (computer: string): Box => {
    const known = boxes.get(computer);
    if (known) {
      return known;
    }
    const made: Box = { computer, line: null, opening: null, watch: null, idle: null, active: 0 };
    boxes.set(computer, made);

    return made;
  };

  const clearIdle = (box: Box) => {
    box.idle?.();
    box.idle = null;
  };

  const closeLine = (box: Box) => {
    box.watch?.stop();
    box.watch = null;
    clearIdle(box);
    const line = box.line;
    box.line = null;
    line?.close();
  };

  const scheduleIdle = (box: Box) => {
    clearIdle(box);
    box.idle = later(idleMs, () => {
      box.idle = null;
      if (box.active > 0) {
        scheduleIdle(box);
        return;
      }
      closeLine(box);
    });
  };

  const begin = (box: Box) => {
    box.active += 1;
    clearIdle(box);
  };

  const end = (box: Box) => {
    box.active -= 1;
    if (box.active === 0 && box.line) {
      scheduleIdle(box);
    }
  };

  async function lineFor(computer: string): Promise<ComputerLine | null> {
    if (closed) {
      return null;
    }
    const box = boxOf(computer);
    if (box.line) {
      return box.line;
    }
    if (box.opening) {
      try {
        return await box.opening;
      } catch {
        return null;
      }
    }
    const opening = open(computer);
    box.opening = opening;
    try {
      const line = await opening;
      if (boxes.get(computer) !== box) {
        line.close();
        return null;
      }
      box.opening = null;
      box.line = line;
      box.watch = watchLine({
        now,
        later,
        say: () => {
          try {
            line.say({ kind: PHONE_PING });

            return true;
          } catch {
            return false;
          }
        },
        lost: () => {
          if (box.line !== line) {
            return;
          }
          closeLine(box);
        }
      });
      line.heard(() => {
        if (box.line === line) {
          box.watch?.heard();
        }
      });
      void line.ended.then(() => {
        if (box.line !== line) {
          return;
        }
        box.watch?.stop();
        box.watch = null;
        box.line = null;
        clearIdle(box);
      });
      scheduleIdle(box);

      return line;
    } catch {
      box.opening = null;
      return null;
    }
  }

  function roundTrip(line: ComputerLine, call: GroupCall, body: unknown, cid: string): Promise<RoundReply> {
    return new Promise((resolve) => {
      let done = false;
      let stop = () => undefined as void;
      const finish = (reply: RoundReply) => {
        if (done) {
          return;
        }
        done = true;
        stop();
        resolve(reply);
      };
      stop = line.heard((message) => {
        if (message.kind === GROUP_ANSWER && message.cid === cid) {
          finish({ how: Round.Answer, body: message.body });
          return;
        }
        if (message.kind === GROUP_REFUSED && message.of === GROUP_CALL && (message.cid === undefined || message.cid === cid)) {
          finish({ how: Round.Refused });
        }
      });
      void line.ended.then(() => finish({ how: Round.Lost }));
      try {
        line.say({ kind: GROUP_CALL, cid, call, body });
      } catch {
        finish({ how: Round.Lost });
      }
    });
  }

  async function probe(computer: string, chat: string): Promise<Member | null> {
    const line = await lineFor(computer);
    if (!line) {
      return null;
    }
    const box = boxOf(computer);
    begin(box);
    const reply = await roundTrip(line, GroupCall.Chat, { chat }, randomUUID());
    end(box);
    if (reply.how !== Round.Answer) {
      return null;
    }
    const member = reply.body as Partial<Member> | null;
    if (!member || typeof member !== 'object' || member.open !== true) {
      return null;
    }

    return member as Member;
  }

  async function find(chat: string): Promise<Member | null> {
    if (closed) {
      return null;
    }
    const known = where.get(chat);
    if (known) {
      const member = await probe(known, chat);
      if (member) {
        return { ...member, computer: known, open: true };
      }
      where.delete(chat);
    }
    const found = await Promise.all(
      (await online())
        .filter((each) => each.id !== known)
        .map(async (each): Promise<Member | null> => {
          const member = await probe(each.id, chat);

          return member ? { ...member, computer: each.id, open: true } : null;
        })
    );
    const hit = found.find((each): each is Member => each !== null) ?? null;
    if (hit?.computer) {
      where.set(chat, hit.computer);
    }

    return hit;
  }

  async function targetOf(chat: string): Promise<string | null> {
    const known = where.get(chat);
    if (known) {
      return known;
    }
    const found = await find(chat);

    return found?.computer ?? null;
  }

  async function ask(chat: string, call: GroupCall, body: unknown): Promise<unknown | null> {
    if (closed) {
      return null;
    }
    if (call === GroupCall.Chat) {
      return find(chat);
    }
    const target = await targetOf(chat);
    if (!target || closed) {
      return null;
    }
    const cid = randomUUID();
    let offAt: number | null = null;
    for (;;) {
      if (closed) {
        return null;
      }
      const line = await lineFor(target);
      if (!line) {
        if (closed) {
          return null;
        }
        offAt ??= now();
        if (now() - offAt >= offMs) {
          return { error: GROUP_OFFLINE };
        }
        await wait(retryMs);
        continue;
      }
      const box = boxOf(target);
      begin(box);
      const reply = await roundTrip(line, call, body, cid);
      end(box);
      if (closed) {
        return null;
      }
      if (reply.how === Round.Answer) {
        offAt = null;
        return reply.body ?? null;
      }
      if (reply.how === Round.Refused) {
        return null;
      }
      if (box.line === line) {
        closeLine(box);
      }
      offAt ??= now();
      if (now() - offAt >= offMs) {
        return { error: GROUP_OFFLINE };
      }
      await wait(retryMs);
    }
  }

  const close = () => {
    closed = true;
    wakes.forEach((wake) => wake());
    boxes.forEach(closeLine);
    boxes.clear();
  };

  return { ask, find, close };
}
