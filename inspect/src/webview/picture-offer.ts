import type { CachedSnap } from '../host/flows-cache';
import type { EncodedPicture, PictureKind } from './picture-encode';

export const FIRST_MS = 30_000;
export const PAUSE_MS = 5 * 60_000;

const HOME_PREFIX = '/::';
const DESKTOP_SUFFIX = '::desktop';

export type OfferDeps = {
  source: (entry: CachedSnap) => Promise<string | null>;
  encode: (url: string, kind: PictureKind) => Promise<EncodedPicture | null>;
  send: (picture: EncodedPicture) => Promise<unknown> | unknown;
  allowed: () => Promise<boolean> | boolean;
  today: () => string;
  lastDay: () => string | null;
  markDay: (day: string) => void;
};

const chooseFrom = (entries: CachedSnap[]): CachedSnap | undefined => {
  const desktop = entries.filter((entry) => entry.key.endsWith(DESKTOP_SUFFIX));
  const pool = desktop.length > 0 ? desktop : entries;

  return pool.length > 1 ? (pool.find((entry) => entry.key.startsWith(HOME_PREFIX)) ?? pool.at(-1)) : pool[0];
};

export function pictureOffer({ source, encode, send, allowed, today, lastDay, markDay }: OfferDeps) {
  let seen: CachedSnap[] = [];
  let edited = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const due = () => lastDay() === null || (edited && lastDay() !== today());

  async function take(): Promise<void> {
    const entry = chooseFrom(seen);
    if (!entry || !due() || !(await allowed())) {
      return;
    }

    const url = await source(entry).catch(() => null);
    const picture = url ? await encode(url, 'page').catch(() => null) : null;
    if (!picture) {
      return;
    }

    await send(picture);
    markDay(today());
    edited = false;
  }

  return {
    snaps(entries: CachedSnap[]): void {
      if (entries.length === 0) {
        return;
      }

      seen = [...seen.filter((one) => !entries.some((entry) => entry.key === one.key)), ...entries];
      edited = true;
      clearTimeout(timer);
      timer = setTimeout(() => void take(), lastDay() === null ? FIRST_MS : PAUSE_MS);
    },
    leave(): Promise<void> {
      clearTimeout(timer);

      return take();
    },
    close(): void {
      clearTimeout(timer);
    }
  };
}
