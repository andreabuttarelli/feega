import type { Trails } from './trails';
import { ItemKind, type Item } from './types';

export const BRIEF_MAX_CHARS = 12000;

export const EARLIER_LINE = 'Earlier in this chat, before it moved to this project:';
export const EARLIER_WITH_NEW_ASK = 'Earlier in this chat, in another project:';

export enum Ask {
  Repeated = 'repeated',
  New = 'new'
}

const LINE_OF: Record<Ask, string> = { [Ask.Repeated]: EARLIER_LINE, [Ask.New]: EARLIER_WITH_NEW_ASK };

const SECTION_GAP = '\n\n';
const LINE_GAP = '\n';

const formatLine = (item: Item): string | null => {
  if (item.kind === ItemKind.User) {
    const text = item.text.trim();

    return text ? `User: ${text}` : null;
  }

  if (item.kind === ItemKind.Agent) {
    const text = item.text.trim();

    return text ? `Agent: ${text}` : null;
  }

  return null;
};

const lastAsk = (items: Item[]): string => {
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const item = items[i];
    if (item.kind === ItemKind.User) {
      return item.text.trim();
    }
  }

  return '';
};

const closeOf = (kind: Ask): string => `${SECTION_GAP}${LINE_OF[kind]}`;

export const isBrief = (text: string): boolean => Object.values(Ask).some((kind) => text.includes(closeOf(kind)));

export const newAskOf = (text: string): string | null => (text.includes(closeOf(Ask.New)) ? text.slice(0, text.indexOf(closeOf(Ask.New))) : null);

export const briefOf = (items: Item[], ask: string, kind = Ask.Repeated): string => {
  const close = closeOf(kind);
  const head = `${ask.trim().slice(0, BRIEF_MAX_CHARS - close.length)}${close}`;
  const kept: string[] = [];
  let room = BRIEF_MAX_CHARS - head.length;

  for (const line of items.map(formatLine).reverse()) {
    if (line === null) {
      continue;
    }

    room -= line.length + LINE_GAP.length;
    if (room < 0) {
      break;
    }

    kept.unshift(line);
  }

  return [head, ...kept].join(LINE_GAP);
};

export type MoveRequest = {
  trails: Trails;
  trail: string;
  to: string;
  start: (project: string, text: string) => Promise<string>;
  items: Item[];
  ask?: string;
};

const queues = new Map<string, Promise<void>>();

const serialize = async <T>(id: string, work: () => Promise<T>): Promise<T> => {
  const prior = queues.get(id) ?? Promise.resolve();
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });

  queues.set(id, gate);
  await prior;

  try {
    return await work();
  } finally {
    release();

    if (queues.get(id) === gate) {
      queues.delete(id);
    }
  }
};

export const moveChat = ({ trails, trail, to, start, items, ask }: MoveRequest): Promise<string> =>
  serialize(trail, async () => {
    const text = ask === undefined ? briefOf(items, lastAsk(items)) : briefOf(items, ask, Ask.New);
    const chat = await start(to, text);
    await trails.move(trail, { chat, project: to });

    return chat;
  });
