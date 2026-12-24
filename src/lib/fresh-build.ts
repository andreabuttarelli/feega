import { holdsWork, isAppPage } from './app-pages';

const RELOADED_FROM = 'feega-reloaded-from';
const CHECK_LIMIT_MS = 3000;

export enum Moment {
  Start = 'start',
  Back = 'back'
}

type Deps = { check: () => Promise<boolean>; running: string; storage: Pick<Storage, 'getItem' | 'setItem'>; reload: () => void };

const inTime = (check: Promise<boolean>): Promise<boolean> => Promise.race([check, new Promise<boolean>((resolve) => setTimeout(() => resolve(false), CHECK_LIMIT_MS))]);

function firstReload({ running, storage }: Pick<Deps, 'running' | 'storage'>): boolean {
  try {
    if (storage.getItem(RELOADED_FROM) === running) {
      return false;
    }
    storage.setItem(RELOADED_FROM, running);

    return true;
  } catch {
    return false;
  }
}

export async function freshBuild({ check, running, storage, reload }: Deps): Promise<boolean> {
  if (!(await inTime(check())) || !firstReload({ running, storage })) {
    return true;
  }
  reload();

  return false;
}

export const mayReload = ({ path, moment, touched }: { path: string; moment: Moment; touched: boolean }): boolean => isAppPage(path) && (moment === Moment.Start || (!touched && !holdsWork(path)));
