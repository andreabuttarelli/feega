import { changesOf } from './patch';

type Files = Record<string, string>;

export enum Pending {
  Yes = 'yes',
  No = 'no'
}

type Facts = { original: Files; now: Files; saved: Files | null };

const sameFiles = (a: Record<string, unknown>, b: Record<string, unknown>) => JSON.stringify(a) === JSON.stringify(b);

export function pendingOf({ original, now, saved }: Facts): Pending {
  const changes = changesOf(original, now);
  if (!Object.keys(changes).length) {
    return Pending.No;
  }

  return saved && sameFiles(changes, changesOf(original, saved)) ? Pending.No : Pending.Yes;
}

type UnloadTarget = Pick<Window, 'addEventListener' | 'removeEventListener'>;

export function guardUnload(target: UnloadTarget, pending: () => Pending) {
  const ask = (event: BeforeUnloadEvent) => {
    if (pending() === Pending.No) {
      return;
    }

    event.preventDefault();
    event.returnValue = '';
  };

  target.addEventListener('beforeunload', ask);

  return { release: () => target.removeEventListener('beforeunload', ask) };
}
