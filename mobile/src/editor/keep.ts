export const KEEP_HIDDEN_MS = 5 * 60 * 1000;

export enum Moment {
  Opened = 'opened',
  Hidden = 'hidden',
  MemoryWarning = 'memory-warning',
  Tick = 'tick'
}

export type Place = { computer: string; project: string };

export type Held = (Place & { hiddenAt: number | null }) | null;

export const nothingHeld: Held = null;

type Event = ({ moment: Moment.Opened } & Place) | { moment: Moment.Hidden } | { moment: Moment.MemoryWarning } | { moment: Moment.Tick };

const samePlace = (a: Place, b: Place): boolean => a.computer === b.computer && a.project === b.project;

export function held(now: Held, event: Event, at: number): Held {
  if (event.moment === Moment.Opened) {
    return { computer: event.computer, project: event.project, hiddenAt: null };
  }

  if (now === null) {
    return now;
  }

  if (event.moment === Moment.Hidden) {
    return { ...now, hiddenAt: at };
  }

  if (now.hiddenAt === null) {
    return now;
  }

  if (event.moment === Moment.MemoryWarning) {
    return nothingHeld;
  }

  return at - now.hiddenAt >= KEEP_HIDDEN_MS ? nothingHeld : now;
}

export const kept = (now: Held, place: Place): boolean => now !== null && samePlace(now, place);

export const LOCAL_COMPUTER = 'local';

export type World = { owner: string; computers: string[] };

export const staleIn = (now: Place & { owner: string }, world: World): boolean => now.owner !== world.owner || (now.computer !== LOCAL_COMPUTER && !world.computers.includes(now.computer));
