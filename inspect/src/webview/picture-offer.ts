import type { CachedSnap } from '../host/flows-cache';
import type { EncodedPicture, PictureKind } from './picture-encode';

export const QUIET_MS = 4000;
export const REPEAT_MS = 5 * 60_000;

const HOME_PREFIX = '/::';

export type OfferDeps = {
  encode: (url: string, kind: PictureKind) => Promise<EncodedPicture | null>;
  send: (picture: EncodedPicture) => Promise<unknown> | unknown;
};

const chooseFrom = (entries: CachedSnap[]): CachedSnap | undefined => (entries.length > 1 ? (entries.find((entry) => entry.key.startsWith(HOME_PREFIX)) ?? entries.at(-1)) : entries[0]);

export function pictureOffer({ encode, send }: OfferDeps) {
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
    const picture = await encode(entry.snap.url, 'page').catch(() => null);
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
