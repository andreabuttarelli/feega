import { InboxAct, type InboxAsk, type InboxItem } from '../../webview/inbox-item';

export enum ShareKind {
  Watch = 'inbox-watch',
  Rows = 'inbox-rows',
  Ask = 'inbox-ask'
}

export type Computer = { id: string; name: string };

export type SharedProject = { key: string; name: string; inbox: InboxItem[] };

export type InboxRows = { kind: ShareKind.Rows; projects: SharedProject[]; taken: string[]; unsent: number };

type HeldAsk = { rid: string; project: string; ask: InboxAsk };

export type InboxAskMessage = HeldAsk & { kind: ShareKind.Ask };

export type Held = { name: string; projects: SharedProject[]; asks: HeldAsk[]; unsent?: number };

export type AwayInboxState = Record<string, Held>;

export type AwayInbox = { computer: string; name: string; online: boolean; projects: SharedProject[]; queued: { project: string; id: string; act: InboxAct }[]; unsent: number };

export type OwnInboxDeps = {
  projects: () => SharedProject[];
  act: (project: string, ask: InboxAsk) => void;
  save: (taken: string[]) => void;
  saved: string[];
};

export type AwayInboxesDeps = {
  say: (computer: string, message: InboxAskMessage) => void;
  changed: () => void;
  save: (state: AwayInboxState) => void;
  saved: AwayInboxState;
  newId: () => string;
};

const ROWS_MAX_CHARS = 120_000;
const TAKEN_KEPT = 200;
const MARKED: Partial<Record<InboxAct, Partial<InboxItem>>> = { [InboxAct.Seen]: { seen: true }, [InboxAct.Later]: { later: true } };
const PROJECTS_MAX = 50;
const ITEMS_MAX = 200;
const ASK_TEXT_MAX = 20_000;
const ID_MAX = 100;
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

const fitting = (projects: SharedProject[]): SharedProject[] => {
  let left = ROWS_MAX_CHARS;
  const fits = (item: InboxItem): boolean => {
    const size = JSON.stringify(item).length;
    if (size > left) {
      return false;
    }
    left -= size;

    return true;
  };
  const kept = new Set(
    projects
      .flatMap((project) => project.inbox)
      .sort((a, b) => b.at - a.at)
      .slice(0, ITEMS_MAX)
      .filter(fits)
  );

  return projects.slice(0, PROJECTS_MAX).map((project) => ({ ...project, inbox: project.inbox.filter((item) => kept.has(item)) }));
};

const waitingIn = (projects: SharedProject[]): number => projects.flatMap((project) => project.inbox).filter((item) => !item.later).length;

const countOf = (value: unknown): number => (Number.isInteger(value) ? Math.max(0, value as number) : 0);

export const rowsOf = (value: unknown): InboxRows | null => {
  const { kind, projects, taken, unsent } = fieldsOf(value);

  return kind === ShareKind.Rows && Array.isArray(projects) && projects.length <= PROJECTS_MAX && projects.every(isProject) && areTexts(taken) ? { kind, projects, taken: taken as string[], unsent: countOf(unsent) } : null;
};

export const askOf = (value: unknown): InboxAskMessage | null => {
  const { kind, rid, project, ask } = fieldsOf(value);

  return kind === ShareKind.Ask && typeof rid === 'string' && rid.length <= ID_MAX && typeof project === 'string' && isAsk(ask) ? { kind, rid, project, ask: { act: ask.act, id: ask.id, ...(ask.text !== undefined && { text: ask.text }) } } : null;
};

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

const marked = (item: InboxItem, project: string, asks: HeldAsk[]): InboxItem =>
  asks.filter((one) => one.project === project && one.ask.id === item.id).reduce((now, { ask }) => ({ ...now, ...MARKED[ask.act] }), item);

export const awayAskOf = (text: string): { project: string; ask: InboxAsk } | null => {
  try {
    const { project, ask } = fieldsOf(JSON.parse(text));

    return typeof project === 'string' && isAsk(ask) ? { project, ask } : null;
  } catch {
    return null;
  }
};

export function ownInbox({ projects, act, save, saved }: OwnInboxDeps) {
  let taken = saved;

  return {
    rows: (): InboxRows => {
      const all = projects();
      const sent = fitting(all);

      return { kind: ShareKind.Rows, projects: sent, taken, unsent: waitingIn(all) - waitingIn(sent) };
    },
    take: ({ rid, project, ask }: InboxAskMessage): void => {
      if (taken.includes(rid) || !projects().some((one) => one.key === project)) {
        return;
      }
      taken = [...taken, rid].slice(-TAKEN_KEPT);
      save(taken);
      act(project, ask);
    }
  };
}

export function awayInboxes({ say, changed, save, saved, newId }: AwayInboxesDeps) {
  const computers = new Map<string, Held>(Object.entries(saved));

  const keep = () => {
    save(Object.fromEntries(computers));
    changed();
  };

  const sayAsk = (computer: string, held: HeldAsk) => say(computer, { kind: ShareKind.Ask, ...held });

  return {
    hear: ({ id, name }: Computer, raw: unknown) => {
      const rows = rowsOf(raw);
      if (!rows) {
        return;
      }
      const waiting = (computers.get(id)?.asks ?? []).filter((one) => !rows.taken.includes(one.rid));
      const next = { name, projects: rows.projects, asks: waiting, unsent: rows.unsent };
      if (!same(computers.get(id), next)) {
        computers.set(id, next);
        keep();
      }
      waiting.filter((one) => rows.projects.some((project) => project.key === one.project)).forEach((one) => sayAsk(id, one));
    },
    ask: (computer: string, project: string, ask: InboxAsk) => {
      const held = computers.get(computer);
      if (!held || held.asks.some((one) => one.project === project && same(one.ask, ask))) {
        return;
      }
      const one = { rid: newId(), project, ask };
      held.asks = [...held.asks, one];
      keep();
      sayAsk(computer, one);
    },
    keepOnly: (ids: string[]) => {
      const left = [...computers.keys()].filter((id) => !ids.includes(id));
      left.forEach((id) => computers.delete(id));
      left.length > 0 && keep();
    },
    rows: (online: string[]): AwayInbox[] =>
      [...computers].map(([computer, { name, projects, asks, unsent = 0 }]) => ({
        computer,
        name,
        online: online.includes(computer),
        projects: projects.map((project) => ({ ...project, inbox: project.inbox.map((item) => marked(item, project.key, asks)) })),
        queued: asks.map(({ project, ask }) => ({ project, id: ask.id, act: ask.act })),
        unsent
      }))
  };
}

export type OwnInbox = ReturnType<typeof ownInbox>;

export type AwayInboxes = ReturnType<typeof awayInboxes>;
