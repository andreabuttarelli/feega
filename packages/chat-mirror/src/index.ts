export const PHONE_REQUEST_PREFIX = 'phone-';
export const RESYNC_REQUEST_PREFIX = 'resync-';
export const CHANGES_KEPT = 500;

const USER = 'user';
const ERROR = 'error';

export type Splice<T> = { at: number; remove: number; add: T[] } | { at: number; grow: string };

export type Change<T> = Splice<T> & { seq: number };

export type Mirror<T> = { epoch: string; seq: number; items: T[] };

export type Have = { epoch: string; seq: number };

type Told = { kind: string; text?: string; mids?: string[]; local?: true; unsent?: true };

const grownFrom = (before: Told, after: Told): string | null => {
  if (before.kind !== after.kind || before.text === undefined || !after.text?.startsWith(before.text)) {
    return null;
  }

  return after.text.slice(before.text.length);
};

export function changeBetween<T extends Told>(before: T[], after: T[]): Splice<T> | null {
  let head = 0;
  while (head < before.length && head < after.length && before[head] === after[head]) {
    head++;
  }

  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) {
    tail++;
  }

  const remove = before.length - head - tail;
  const add = after.slice(head, after.length - tail);
  if (remove === 0 && add.length === 0) {
    return null;
  }

  const grow = remove === 1 && add.length === 1 ? grownFrom(before[head], add[0]) : null;

  return grow ? { at: head, grow } : { at: head, remove, add };
}

const spliced = <T extends Told>(items: T[], change: Change<T>): T[] => {
  if ('grow' in change) {
    return items.map((item, at) => (at === change.at ? { ...item, text: `${item.text}${change.grow}` } : item));
  }

  return [...items.slice(0, change.at), ...change.add, ...items.slice(change.at + change.remove)];
};

export function applyChange<T extends Told>(mirror: Mirror<T>, epoch: string, change: Change<T>): Mirror<T> | null {
  if (mirror.epoch !== epoch || change.seq > mirror.seq + 1) {
    return null;
  }

  if (change.seq <= mirror.seq) {
    return mirror;
  }

  return { epoch, seq: change.seq, items: spliced(mirror.items, change) };
}

export const applyChanges = <T extends Told>(mirror: Mirror<T>, epoch: string, changes: Change<T>[]): Mirror<T> | null => changes.reduce<Mirror<T> | null>((held, change) => held && applyChange(held, epoch, change), mirror.epoch === epoch ? mirror : null);

export function changesSince<T>(log: Change<T>[], head: number, have: number): Change<T>[] | null {
  if (have === head) {
    return [];
  }

  if (have > head || !log.length || log[0].seq > have + 1) {
    return null;
  }

  return log.filter((change) => change.seq > have);
}

const usersIn = (items: Told[]): number => items.filter((item) => item.kind === USER).length;

export function stillLocal<T extends Told>(shown: T[], host: T[]): T[] {
  const named = new Set(host.flatMap((item) => item.mids ?? []));
  const moved = usersIn(host) > usersIn(shown.filter((item) => !item.local));

  return shown.filter((item) => {
    if (item.kind === ERROR) {
      return (item.local || item.unsent) && !moved;
    }

    if (!item.local) {
      return false;
    }

    return item.mids ? !item.mids.some((mid) => named.has(mid)) : !moved;
  });
}

type Asking<C> = { kind: string; connect?: C[]; origin?: string };

const AGENT = 'agent';
const FEEGA_ORIGIN = 'feega';

export function connectsAt<C>(items: Asking<C>[]): Map<number, C[][]> {
  const cards = new Map<number, C[][]>();
  let waiting: { at: number; connect: C[]; byFeega: boolean }[] = [];

  items.forEach((item, at) => {
    if (item.kind === USER && item.connect) {
      waiting.push({ at, connect: item.connect, byFeega: item.origin === FEEGA_ORIGIN });
    }
    if (item.kind === AGENT && waiting.length) {
      const answered = waiting.filter((task) => task.byFeega).map((task) => task.connect);
      answered.length && cards.set(at, answered);
      waiting = [];
    }
  });
  waiting.forEach((task) => cards.set(task.at, [task.connect]));

  return cards;
}
