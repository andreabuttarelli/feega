import { InboxAct, type InboxAsk, type InboxItem } from '../../webview/inbox-item';

export enum ShareKind {
  Rows = 'inbox-rows',
  Ask = 'inbox-ask',
  Taken = 'inbox-taken'
}

export type Computer = { id: string; name: string };

export type SharedProject = { key: string; name: string; inbox: InboxItem[] };

export type ShareMessage =
  | { kind: ShareKind.Rows; projects: SharedProject[] }
  | { kind: ShareKind.Ask; rid: string; project: string; ask: InboxAsk }
  | { kind: ShareKind.Taken; rid: string };

type HeldAsk = { rid: string; project: string; ask: InboxAsk };

type Held = { name: string; projects: SharedProject[]; asks: HeldAsk[] };

export type AwayInboxState = Record<string, Held>;

export type AwayInbox = { computer: string; name: string; online: boolean; projects: SharedProject[]; queued: { project: string; id: string }[] };

export type OwnInboxDeps = {
  projects: () => SharedProject[];
  act: (project: string, ask: InboxAsk) => void;
  save: (taken: string[]) => void;
  saved: string[];
};

export type AwayInboxesDeps = {
  say: (computer: string, message: ShareMessage) => void;
  changed: () => void;
  save: (state: AwayInboxState) => void;
  saved: AwayInboxState;
  newId: () => string;
};

const TAKEN_KEPT = 1000;
const PROJECTS_MAX = 50;
const ITEMS_MAX = 200;
const ASK_TEXT_MAX = 20_000;
const ACTS: string[] = Object.values(InboxAct);
const TEXTS = ['id', 'agent', 'title', 'body', 'yes'] as const;
const NUMBERS = ['at', 'replies', 'tries'] as const;
const FLAGS = ['sure', 'seen', 'later', 'busy'] as const;

type Fields = Record<string, unknown>;

const fieldsOf = (value: unknown): Fields => (value && typeof value === 'object' ? (value as Fields) : {});

const areTexts = (value: unknown): boolean => Array.isArray(value) && value.every((one) => typeof one === 'string');

const textOrNull = (value: unknown): boolean => value === null || typeof value === 'string';

const isItem = (value: unknown): value is InboxItem => {
  const item = fieldsOf(value);

  return (
    TEXTS.every((part) => typeof item[part] === 'string') &&
    NUMBERS.every((part) => typeof item[part] === 'number') &&
    FLAGS.every((part) => typeof item[part] === 'boolean') &&
    areTexts(item.answers) &&
    areTexts(item.undoes) &&
    textOrNull(item.chat) &&
    textOrNull(item.failure)
  );
};

const isProject = (value: unknown): value is SharedProject => {
  const { key, name, inbox } = fieldsOf(value);

  return typeof key === 'string' && typeof name === 'string' && Array.isArray(inbox) && inbox.length <= ITEMS_MAX && inbox.every(isItem);
};

const isAsk = (value: unknown): value is InboxAsk => {
  const { act, id, text } = fieldsOf(value);

  return ACTS.includes(String(act)) && typeof id === 'string' && (text === undefined || (typeof text === 'string' && text.length <= ASK_TEXT_MAX));
};

const READS: Record<ShareKind, (fields: Fields) => boolean> = {
  [ShareKind.Rows]: ({ projects }) => Array.isArray(projects) && projects.length <= PROJECTS_MAX && projects.every(isProject),
  [ShareKind.Ask]: ({ rid, project, ask }) => typeof rid === 'string' && typeof project === 'string' && isAsk(ask),
  [ShareKind.Taken]: ({ rid }) => typeof rid === 'string'
};

export const shareMessage = (value: unknown): ShareMessage | null => {
  const fields = fieldsOf(value);
  const reads = Object.values(ShareKind).includes(fields.kind as ShareKind) ? READS[fields.kind as ShareKind] : null;

  return reads?.(fields) ? (value as ShareMessage) : null;
};

export function ownInbox({ projects, act, save, saved }: OwnInboxDeps) {
  let taken = saved;

  return {
    rows: (): ShareMessage => ({ kind: ShareKind.Rows, projects: projects().slice(0, PROJECTS_MAX).map((project) => ({ ...project, inbox: project.inbox.slice(0, ITEMS_MAX) })) }),
    take: (raw: unknown): ShareMessage | null => {
      const message = shareMessage(raw);
      if (message?.kind !== ShareKind.Ask) {
        return null;
      }
      const { rid, project, ask } = message;
      if (!taken.includes(rid)) {
        taken = [...taken, rid].slice(-TAKEN_KEPT);
        save(taken);
        act(project, ask);
      }

      return { kind: ShareKind.Taken, rid };
    }
  };
}

export function awayInboxes({ say, changed, save, saved, newId }: AwayInboxesDeps) {
  const computers = new Map<string, Held>(Object.entries(saved));
  const connected = new Set<string>();

  const keep = () => {
    save(Object.fromEntries(computers));
    changed();
  };

  const sayAsk = (computer: string, held: HeldAsk) => say(computer, { kind: ShareKind.Ask, ...held });

  return {
    hear: (computer: string, raw: unknown) => {
      const held = computers.get(computer);
      const message = shareMessage(raw);
      if (!held || !message || message.kind === ShareKind.Ask) {
        return;
      }
      if (message.kind === ShareKind.Rows) {
        held.projects = message.projects;
      }
      if (message.kind === ShareKind.Taken) {
        held.asks = held.asks.filter((one) => one.rid !== message.rid);
      }
      keep();
    },
    online: ({ id, name }: Computer) => {
      const held = { ...(computers.get(id) ?? { projects: [], asks: [] }), name };
      computers.set(id, held);
      connected.add(id);
      held.asks.forEach((one) => sayAsk(id, one));
      keep();
    },
    offline: (computer: string) => {
      connected.delete(computer);
      changed();
    },
    ask: (computer: string, project: string, ask: InboxAsk) => {
      const held = computers.get(computer);
      if (!held) {
        return;
      }
      const one = { rid: newId(), project, ask };
      held.asks = [...held.asks, one];
      keep();
      connected.has(computer) && sayAsk(computer, one);
    },
    keepOnly: (ids: string[]) => {
      const left = [...computers.keys()].filter((id) => !ids.includes(id));
      left.forEach((id) => (computers.delete(id), connected.delete(id)));
      left.length > 0 && keep();
    },
    rows: (): AwayInbox[] =>
      [...computers].map(([computer, { name, projects, asks }]) => ({
        computer,
        name,
        online: connected.has(computer),
        projects,
        queued: asks.map(({ project, ask }) => ({ project, id: ask.id }))
      }))
  };
}

export type OwnInbox = ReturnType<typeof ownInbox>;

export type AwayInboxes = ReturnType<typeof awayInboxes>;
