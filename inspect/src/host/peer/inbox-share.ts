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

export type InboxShareState = { computers: Record<string, Held>; taken: string[] };

export type AwayInbox = { computer: string; name: string; online: boolean; projects: SharedProject[]; queued: { project: string; id: string }[] };

export type InboxShareDeps = {
  send: (computer: string, message: ShareMessage) => void;
  own: () => SharedProject[];
  act: (project: string, ask: InboxAsk) => void;
  changed: () => void;
  save: (state: InboxShareState) => void;
  saved: InboxShareState | null;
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

export function inboxShare({ send, own, act, changed, save, saved, newId }: InboxShareDeps) {
  const computers = new Map<string, Held>(Object.entries(saved?.computers ?? {}));
  const connected = new Set<string>();
  let taken = saved?.taken ?? [];

  const keep = () => {
    save({ computers: Object.fromEntries(computers), taken });
    changed();
  };

  const heldFor = ({ id, name }: Computer): Held => {
    const held = { ...(computers.get(id) ?? { projects: [], asks: [] }), name };
    computers.set(id, held);

    return held;
  };

  const rowsNow = (): ShareMessage => ({ kind: ShareKind.Rows, projects: own().slice(0, PROJECTS_MAX).map((project) => ({ ...project, inbox: project.inbox.slice(0, ITEMS_MAX) })) });

  const sendAsk = (computer: string, held: HeldAsk) => send(computer, { kind: ShareKind.Ask, ...held });

  const takeAsk = (from: Computer, { rid, project, ask }: HeldAsk) => {
    if (!taken.includes(rid)) {
      taken = [...taken, rid].slice(-TAKEN_KEPT);
      keep();
      act(project, ask);
    }
    send(from.id, { kind: ShareKind.Taken, rid });
  };

  const hear = (from: Computer, raw: unknown) => {
    const message = shareMessage(raw);
    if (!message) {
      return;
    }
    if (message.kind === ShareKind.Ask) {
      takeAsk(from, message);

      return;
    }
    const held = heldFor(from);
    if (message.kind === ShareKind.Rows) {
      held.projects = message.projects;
    }
    if (message.kind === ShareKind.Taken) {
      held.asks = held.asks.filter((one) => one.rid !== message.rid);
    }
    keep();
  };

  return {
    hear,
    publish: () => connected.forEach((computer) => send(computer, rowsNow())),
    online: (computer: Computer) => {
      connected.add(computer.id);
      const { asks } = heldFor(computer);
      send(computer.id, rowsNow());
      asks.forEach((one) => sendAsk(computer.id, one));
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
      connected.has(computer) && sendAsk(computer, one);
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

export type InboxShare = ReturnType<typeof inboxShare>;
