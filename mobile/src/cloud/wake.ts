import { isKeptChat, keptChatId, keptUuidOf, replyMidOf, KeptStatus, type KeptPicture, type KeptTurnInput } from './kept-chats';
import { Result, type Outcome } from './open';
import type { SendPicture, Transport } from '../transport/types';

export type Waiting = {
  mid: string;
  text: string;
  chat: string | null;
  at: number;
  reply?: string;
  kept?: string;
  machineChat?: string;
  direct?: boolean;
  savedUser?: boolean;
  savedReply?: boolean;
  needsWork?: boolean;
  pictures?: string[];
};

export type WakeStore = { load: () => Promise<string | null>; save: (text: string) => Promise<unknown> };

export enum Phase {
  Idle = 'idle',
  Waking = 'waking',
  Refused = 'refused'
}

export type Wake = { waiting: Waiting[]; phase: Phase; line: string; result?: Result };

export type KeptPendingTurn = {
  mid: string;
  text: string;
  reply: string;
  mids: string[];
  pictures?: KeptPicture[];
};

export type KeptPending = {
  machineChat: string | null;
  turns: KeptPendingTurn[];
};

export type KeptPort = {
  newId: () => string;
  save: (project: string, uuid: string, turns: KeptTurnInput[], machineChat?: string | null) => Promise<KeptStatus>;
  pending: (uuid: string) => Promise<KeptPending | null>;
  moved: (uuid: string, machineChat: string, mids: string[]) => Promise<void>;
  find?: (project: string, machineChat: string) => Promise<string | null>;
};

type PendingLink = {
  project: string;
  uuid: string;
  machineChat: string;
  mids: string[];
};

const LINKS_KEY = '__links';

export type WakePorts = {
  store: WakeStore;
  open: (project: string) => Promise<Outcome>;
  enter: (project: string) => Promise<void>;
  deliver: (project: string, message: Waiting) => Promise<string>;
  adopt?: (project: string, messages: Waiting[], chat: string | null) => Promise<string>;
  kept?: KeptPort;
  pause?: (ms: number) => Promise<unknown>;
};

const RETRY_LINE = 'Could not send yet. Try again.';
const HIDDEN_WORDS = /machine|session|sandbox|server|computer/i;
const KNOCKS = 15;
const KNOCK_AGAIN_MS = 2000;

const realPause = (ms: number): Promise<unknown> => new Promise((resolve) => setTimeout(resolve, ms));
export const CLOUD_AGENT = 'feega';
const EMPTY: Wake = { waiting: [], phase: Phase.Idle, line: '' };

export const startInCloud = (transport: Pick<Transport, 'start'>, text: string, mid: string, pictures: SendPicture[] = []): Promise<string> =>
  transport.start(text, { provider: CLOUD_AGENT }, { context: null, files: [], mid, ...(pictures.length > 0 && { pictures }) });

const plain = (line: string): string => (!line || HIDDEN_WORDS.test(line) ? RETRY_LINE : line);

const leadingReplied = (list: Waiting[], chat: string | null): Waiting[] => {
  const group: Waiting[] = [];

  for (const one of list) {
    if (one.reply === undefined || one.chat !== chat) {
      break;
    }

    group.push(one);
  }

  return group;
};

const leadingPending = (list: Waiting[], chat: string | null, answering: Map<string, Promise<void>>): Promise<void> | undefined => {
  for (const one of list) {
    if (one.chat !== chat) {
      return undefined;
    }

    const pending = answering.get(one.mid);
    if (pending) {
      return pending;
    }

    if (one.reply === undefined) {
      return undefined;
    }
  }

  return undefined;
};

export function wakeOf({ store, open, enter, deliver, adopt, kept, pause = realPause }: WakePorts) {
  let all: Record<string, Wake> = {};
  let links: PendingLink[] = [];
  let gen = 0;
  let loading: Promise<void> | null = null;
  const running = new Map<string, Promise<void>>();
  const answering = new Map<string, Promise<void>>();
  const made = new Map<string, string>();
  const moved = new Map<string, string>();
  const keptNew = new Map<string, string>();
  const keptChat = new Map<string, string>();
  const finding = new Map<string, Promise<string>>();
  const notOffered = new Set<string>();
  const listeners = new Set<() => void>();

  const of = (project: string): Wake => all[project] ?? EMPTY;

  const set = (project: string, next: Partial<Wake>): void => {
    all = { ...all, [project]: { ...of(project), ...next } };
    listeners.forEach((listener) => listener());
  };

  const save = (): Promise<unknown> => {
    const data: Record<string, unknown> = Object.fromEntries(Object.entries(all).map(([project, wake]) => [project, wake.waiting]));
    if (links.length > 0) {
      data[LINKS_KEY] = links;
    }

    return store.save(JSON.stringify(data)).catch(() => undefined);
  };

  const load = (): Promise<void> => {
    const token = gen;
    loading ??= store.load().then(
      (text) => {
        if (token !== gen) {
          return;
        }

        const parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
        const storedLinks = parsed[LINKS_KEY];
        if (Array.isArray(storedLinks)) {
          links = [...(storedLinks as PendingLink[]), ...links];
        }

        for (const [project, waiting] of Object.entries(parsed)) {
          if (project === LINKS_KEY || !Array.isArray(waiting)) {
            continue;
          }

          set(project, { waiting: [...(waiting as Waiting[]), ...of(project).waiting] });
        }
      },
      () => undefined
    );

    return loading;
  };

  const updateOne = (project: string, mid: string, patch: Partial<Waiting>): void => {
    const current = of(project).waiting;
    if (!current.some((one) => one.mid === mid)) {
      return;
    }

    set(project, { waiting: current.map((one) => (one.mid === mid ? { ...one, ...patch } : one)) });
  };

  const dropOne = (project: string, mid: string): void => {
    set(project, { waiting: of(project).waiting.filter((one) => one.mid !== mid) });
  };

  const markMoved = (project: string, head: Waiting, uuid: string, chat: string): void => {
    const keptId = keptChatId(project, uuid);
    if (head.chat !== null && isKeptChat(head.chat)) {
      moved.set(head.chat, chat);
      moved.set(keptId, chat);
      listeners.forEach((listener) => listener());

      return;
    }

    if (head.chat === null) {
      made.set(project, chat);
    }

    if (chat !== keptId) {
      moved.set(keptId, chat);
    }

    listeners.forEach((listener) => listener());
  };

  const sendMoved = async (project: string, uuid: string, machineChat: string, mids: string[], token: number): Promise<void> => {
    if (!kept || mids.length === 0 || token !== gen) {
      return;
    }

    try {
      await kept.moved(uuid, machineChat, mids);
    } catch {
      if (token !== gen) {
        return;
      }

      links = [...links, { project, uuid, machineChat, mids }];
      await save();
    }
  };

  const retryLinks = async (project: string, token: number): Promise<void> => {
    if (!kept || notOffered.has(project)) {
      return;
    }

    const mine = links.filter((one) => one.project === project);
    if (mine.length === 0) {
      return;
    }

    const remaining: PendingLink[] = [];
    for (const one of mine) {
      if (token !== gen) {
        return;
      }

      try {
        await kept.moved(one.uuid, one.machineChat, one.mids);
      } catch {
        remaining.push(one);
      }
    }

    if (token !== gen) {
      return;
    }

    links = [...links.filter((one) => one.project !== project), ...remaining];
    await save();
  };

  const keptFor = async (project: string, message: Waiting, token: number): Promise<string | undefined> => {
    if (!kept || notOffered.has(project)) {
      return undefined;
    }

    const fromChat = message.chat ? keptUuidOf(message.chat) : null;
    if (fromChat) {
      return fromChat;
    }

    if (message.kept) {
      return message.kept;
    }

    if (message.chat === null) {
      const existing = keptNew.get(project);
      if (existing) {
        return existing;
      }

      const created = kept.newId();
      keptNew.set(project, created);

      return created;
    }

    const key = `${project}\n${message.chat}`;
    const cached = keptChat.get(key);
    if (cached) {
      return cached;
    }

    const pendingFind = finding.get(key);
    if (pendingFind) {
      return pendingFind;
    }

    const lookup = (kept.find ? kept.find(project, message.chat) : Promise.resolve(null))
      .then(
        (found) => {
          const chosen = found ?? kept.newId();
          if (token === gen) {
            keptChat.set(key, chosen);
          }

          return chosen;
        },
        () => {
          const chosen = kept.newId();
          if (token === gen) {
            keptChat.set(key, chosen);
          }

          return chosen;
        }
      )
      .finally(() => {
        if (token === gen) {
          finding.delete(key);
        }
      });
    finding.set(key, lookup);

    return lookup;
  };

  const turnsOf = (entry: Waiting): KeptTurnInput[] => {
    const turns: KeptTurnInput[] = [];
    if (!entry.savedUser) {
      turns.push({ mid: entry.mid, role: 'user', text: entry.text, ...(entry.pictures?.length && { pictures: entry.pictures }) });
    }

    if (entry.reply !== undefined && !entry.savedReply) {
      turns.push({ mid: replyMidOf(entry.mid), role: 'assistant', text: entry.reply });
    }

    return turns;
  };

  const saveEntry = async (project: string, mid: string, token: number): Promise<KeptStatus> => {
    if (!kept || notOffered.has(project) || token !== gen) {
      return KeptStatus.NotOffered;
    }

    const entry = of(project).waiting.find((one) => one.mid === mid);
    if (!entry || !entry.kept) {
      return KeptStatus.Ok;
    }

    const turns = turnsOf(entry);
    if (turns.length === 0) {
      if (entry.reply !== undefined) {
        dropOne(project, mid);
        await save();
      }

      return KeptStatus.Ok;
    }

    const machineChat = entry.machineChat ?? (entry.chat && !isKeptChat(entry.chat) ? entry.chat : undefined);
    const status = await kept.save(project, entry.kept, turns, machineChat);
    if (token !== gen) {
      return KeptStatus.Ok;
    }

    if (status === KeptStatus.NotOffered) {
      notOffered.add(project);

      return status;
    }

    if (status !== KeptStatus.Ok) {
      return status;
    }

    const savedUser = true;
    const savedReply = entry.reply !== undefined ? true : entry.savedReply;
    if (entry.chat === null && !made.has(project) && keptNew.get(project) === entry.kept) {
      made.set(project, keptChatId(project, entry.kept));
    }

    if (savedUser && savedReply) {
      dropOne(project, mid);
    } else {
      updateOne(project, mid, { savedUser, savedReply });
    }

    await save();

    return KeptStatus.Ok;
  };

  const needsMachine = (project: string, list: Waiting[]): boolean => {
    if (!kept || notOffered.has(project)) {
      return true;
    }

    return list.some((one) => !one.kept || !one.direct || one.needsWork === true);
  };

  const retrySaves = async (project: string, token: number): Promise<void> => {
    const snapshot = [...of(project).waiting];
    for (const one of snapshot) {
      if (token !== gen) {
        return;
      }

      if (answering.has(one.mid)) {
        continue;
      }

      const status = await saveEntry(project, one.mid, token);
      if (token !== gen) {
        return;
      }

      if (status === KeptStatus.NotOffered) {
        await run(project);

        return;
      }
    }
  };

  const track = (project: string, mid: string, answer: Promise<string | null>, directKept: boolean, token: number): void => {
    const done = answer
      .then(
        async (text) => {
          if (token !== gen) {
            return;
          }

          const current = of(project).waiting.find((one) => one.mid === mid);
          if (!current) {
            return;
          }

          if (text === null) {
            updateOne(project, mid, { needsWork: true });
            await save();

            return;
          }

          updateOne(project, mid, { reply: text });
          await save();
          if (directKept && !notOffered.has(project)) {
            await saveEntry(project, mid, token);
          }
        },
        async () => {
          if (token !== gen) {
            return;
          }

          if (directKept) {
            updateOne(project, mid, { needsWork: true });
            await save();
          }
        }
      )
      .finally(() => {
        if (token === gen) {
          answering.delete(mid);
        }
      });
    answering.set(mid, done);
  };

  const knock = async (project: string): Promise<void> => {
    for (let left = KNOCKS; ; left--) {
      try {
        return await enter(project);
      } catch (error) {
        if (left <= 1) {
          throw error;
        }

        await pause(KNOCK_AGAIN_MS);
      }
    }
  };

  const fail = (project: string, line: string, result: Result): void => {
    if (of(project).waiting.length === 0) {
      set(project, { phase: Phase.Idle, line: '', result: undefined });

      return;
    }

    set(project, { phase: Phase.Refused, line, result });
  };

  const handover = async (project: string, uuid: string, head: Waiting, token: number): Promise<string | null> => {
    const server = kept && !notOffered.has(project) ? await kept.pending(uuid) : null;
    if (token !== gen) {
      return null;
    }

    const fromMade = head.chat === null ? made.get(project) : undefined;
    const fromMoved = moved.get(keptChatId(project, uuid)) ?? (head.chat ? moved.get(head.chat) : undefined);
    const baseChat = head.machineChat ?? server?.machineChat ?? fromMoved ?? fromMade ?? (head.chat && !isKeptChat(head.chat) ? head.chat : null);
    const local = of(project).waiting.filter((one) => one.reply !== undefined && (one.kept === uuid || (one.chat ? keptUuidOf(one.chat) === uuid : false)));
    const seen = new Set<string>();
    const combined: Waiting[] = [];
    const mids: string[] = [];

    for (const turn of server?.turns ?? []) {
      if (seen.has(turn.mid)) {
        continue;
      }

      seen.add(turn.mid);
      const pictures = turn.pictures?.map((picture) => picture.id);
      combined.push({ mid: turn.mid, text: turn.text, reply: turn.reply, chat: baseChat, at: 0, ...(pictures?.length && { pictures }) });
      mids.push(...turn.mids);
    }

    for (const one of local) {
      if (seen.has(one.mid)) {
        continue;
      }

      seen.add(one.mid);
      combined.push({ ...one, chat: baseChat });
      mids.push(one.mid, replyMidOf(one.mid));
    }

    let target = baseChat;
    if (adopt && combined.length > 0) {
      target = await adopt(project, combined, baseChat);
      if (token !== gen) {
        return null;
      }

      await sendMoved(project, uuid, target, mids, token);
      if (token !== gen) {
        return null;
      }
    }

    if (local.length > 0) {
      const removed = new Set(local.map((one) => one.mid));
      set(project, { waiting: of(project).waiting.filter((one) => !removed.has(one.mid)) });
      await save();
    }

    return target;
  };

  const flush = async (project: string, token: number): Promise<void> => {
    await retryLinks(project, token);
    if (token !== gen) {
      return;
    }

    const quiet = of(project).waiting.length === 0;
    set(project, { phase: quiet ? Phase.Idle : Phase.Waking, line: '', result: undefined });
    const outcome = await open(project);
    if (token !== gen) {
      return;
    }

    if (outcome.result !== Result.Ready) {
      fail(project, outcome.result === Result.NeedsPlan ? '' : plain(outcome.line), outcome.result);

      return;
    }

    await knock(project);
    if (token !== gen) {
      return;
    }

    while (of(project).waiting.length > 0) {
      if (token !== gen) {
        return;
      }

      const head = of(project).waiting[0];
      const pending = answering.get(head.mid);
      if (pending) {
        await pending;
        continue;
      }

      const uuid = head.kept ?? (head.chat ? keptUuidOf(head.chat) : null);
      if (uuid && kept && !notOffered.has(project) && (head.reply === undefined || adopt)) {
        const target = await handover(project, uuid, head, token);
        if (token !== gen) {
          return;
        }

        if (head.reply !== undefined) {
          if (target) {
            markMoved(project, head, uuid, target);
          }

          continue;
        }

        const chat = await deliver(project, { ...head, chat: target });
        if (token !== gen) {
          return;
        }

        await sendMoved(project, uuid, chat, [head.mid], token);
        if (token !== gen) {
          return;
        }

        markMoved(project, head, uuid, chat);
        dropOne(project, head.mid);
        await save();
        continue;
      }

      if (adopt && head.reply !== undefined) {
        const nextPending = leadingPending(of(project).waiting, head.chat, answering);
        if (nextPending) {
          await nextPending;
          continue;
        }

        const group = leadingReplied(of(project).waiting, head.chat);
        const chat = await adopt(project, group, head.chat ?? made.get(project) ?? null);
        if (token !== gen) {
          return;
        }

        if (head.chat === null) {
          made.set(project, chat);
        }

        set(project, { waiting: of(project).waiting.slice(group.length) });
        await save();
        continue;
      }

      const chat = await deliver(project, { ...head, chat: head.chat ?? made.get(project) ?? null });
      if (token !== gen) {
        return;
      }

      head.chat ?? made.set(project, chat);
      set(project, { waiting: of(project).waiting.slice(1) });
      await save();
    }

    if (token !== gen) {
      return;
    }

    set(project, { phase: Phase.Idle });
  };

  const run = (project: string): Promise<void> => {
    const token = gen;
    const current =
      running.get(project) ??
      flush(project, token)
        .catch((error) => {
          if (token !== gen) {
            return;
          }

          fail(project, plain(String((error as Error).message ?? '')), Result.Failed);
        })
        .finally(() => {
          if (token === gen) {
            running.delete(project);
          }
        });
    running.set(project, current);

    return current;
  };

  return {
    of,
    load,
    sentAs: (project: string): string | undefined => made.get(project),
    movedTo: (chat: string): string | undefined => moved.get(chat),
    settle(project: string): void {
      const chat = made.get(project);
      if (!chat) {
        return;
      }

      made.delete(project);
      keptNew.delete(project);
      set(project, { waiting: of(project).waiting.map((one) => ({ ...one, chat: one.chat ?? chat })) });
    },
    async clear(): Promise<void> {
      gen += 1;
      all = {};
      links = [];
      made.clear();
      moved.clear();
      keptNew.clear();
      keptChat.clear();
      finding.clear();
      notOffered.clear();
      running.clear();
      answering.clear();
      loading = Promise.resolve();
      listeners.forEach((listener) => listener());
      await store.save('{}').catch(() => undefined);
    },
    watch: (listener: () => void): (() => void) => (listeners.add(listener), () => void listeners.delete(listener)),
    async warm(project: string): Promise<void> {
      const token = gen;
      await load();
      if (token !== gen) {
        return;
      }

      await run(project);
    },
    async send(project: string, message: Waiting, answer?: Promise<string | null>): Promise<void> {
      const token = gen;
      await load();
      if (token !== gen) {
        return;
      }

      const useKept = Boolean(answer && kept && !notOffered.has(project));
      const keptId = useKept ? await keptFor(project, message, token) : message.kept ?? (message.chat ? keptUuidOf(message.chat) ?? undefined : undefined);
      if (token !== gen) {
        return;
      }

      const entry: Waiting = { ...message, ...(keptId && { kept: keptId }), ...(useKept && { direct: true }) };
      set(project, { waiting: [...of(project).waiting, entry], ...(running.has(project) && { phase: Phase.Waking }) });
      if (answer) {
        track(project, entry.mid, answer, useKept, token);
      }

      await save();
      if (token !== gen) {
        return;
      }

      if (useKept) {
        const questionStatus = await saveEntry(project, entry.mid, token);
        if (token !== gen) {
          return;
        }

        if (questionStatus === KeptStatus.NotOffered) {
          await run(project);

          return;
        }

        await answering.get(entry.mid);
        if (token !== gen) {
          return;
        }

        const still = of(project).waiting.find((one) => one.mid === entry.mid);
        if (!still) {
          return;
        }

        if (still.needsWork || notOffered.has(project)) {
          await run(project);
        }

        return;
      }

      await run(project);
      if (token !== gen) {
        return;
      }

      if (of(project).phase === Phase.Idle && of(project).waiting.length > 0 && needsMachine(project, of(project).waiting)) {
        await run(project);
      }
    },
    async retry(project: string): Promise<void> {
      const token = gen;
      await load();
      if (token !== gen) {
        return;
      }

      await retryLinks(project, token);
      if (token !== gen) {
        return;
      }

      const list = of(project).waiting;
      if (list.length === 0) {
        return;
      }

      if (needsMachine(project, list)) {
        await run(project);

        return;
      }

      await retrySaves(project, token);
    }
  };
}

export const startsIn = (wake: Pick<ReturnType<typeof wakeOf>, 'of' | 'sentAs'>, project: string): boolean => wake.sentAs(project) !== undefined || wake.of(project).waiting.some((one) => one.chat === null);
