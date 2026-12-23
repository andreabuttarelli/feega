import type { CachedSnap } from '../host/flows-cache';
import type { EncodedPicture, PictureKind } from './picture-encode';

export const QUIET_MS = 4000;
export const REPEAT_MS = 5 * 60_000;

const HOME_PREFIX = '/::';

export type OfferDeps = {
  source: (entry: CachedSnap) => Promise<string | null>;
  encode: (url: string, kind: PictureKind) => Promise<EncodedPicture | null>;
  send: (picture: EncodedPicture) => Promise<unknown> | unknown;
};

const DESKTOP_SUFFIX = '::desktop';

const chooseFrom = (entries: CachedSnap[]): CachedSnap | undefined => {
  const desktop = entries.filter((entry) => entry.key.endsWith(DESKTOP_SUFFIX));
  const pool = desktop.length > 0 ? desktop : entries;

  return pool.length > 1 ? (pool.find((entry) => entry.key.startsWith(HOME_PREFIX)) ?? pool.at(-1)) : pool[0];
};

export function pictureOffer({ source, encode, send }: OfferDeps) {
  let batch: CachedSnap[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastAt: number | null = null;

  async function take(): Promise<void> {
    const entry = chooseFrom(batch);
    batch = [];
    if (!entry) {
      return;
    }
    if (lastAt !== null && Date.now() - lastAt < REPEAT_MS) {
      batch = [entry];
      timer = setTimeout(() => void take(), REPEAT_MS - (Date.now() - lastAt));

      return;
    }

    lastAt = Date.now();
    const url = await source(entry).catch(() => null);
    const picture = url ? await encode(url, 'page').catch(() => null) : null;
    if (picture) {
      await send(picture);
    }
  }

  return {
    snaps(entries: CachedSnap[]): void {
      if (entries.length === 0) {
        return;
      }

      batch = [...batch.filter((one) => !entries.some((entry) => entry.key === one.key)), ...entries];
      clearTimeout(timer);
      timer = setTimeout(() => void take(), QUIET_MS);
    },
    close(): void {
      clearTimeout(timer);
    }
  };
}
