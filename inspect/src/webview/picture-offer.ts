import type { CachedSnap } from '../host/flows-cache';
import type { EncodedPicture, PictureKind } from './picture-encode';

export const QUIET_MS = 4000;
export const REPEAT_MS = 5 * 60_000;

export type OfferDeps = {
  encode: (url: string, kind: PictureKind) => Promise<EncodedPicture | null>;
  send: (picture: EncodedPicture) => Promise<unknown> | unknown;
};

export function pictureOffer({ encode, send }: OfferDeps) {
  let latest: CachedSnap | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastAt: number | null = null;

  async function take(): Promise<void> {
    const entry = latest;
    latest = null;
    if (!entry || (lastAt !== null && Date.now() - lastAt < REPEAT_MS)) {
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
      const last = entries.at(-1);
      if (!last) {
        return;
      }

      latest = last;
      clearTimeout(timer);
      timer = setTimeout(() => void take(), QUIET_MS);
    },
    close(): void {
      clearTimeout(timer);
    }
  };
}
