import { PICTURE_TTL_MS } from './picture';
import type { PictureStore } from './picture-ports';

export type CleanupDeps = {
  key: () => string | undefined;
  pictures: () => PictureStore;
};

export async function purgePictures(deps: CleanupDeps, nowMs: number): Promise<number> {
  if (!deps.key()) {
    return 0;
  }

  return deps.pictures().deleteUnused(new Date(nowMs - PICTURE_TTL_MS).toISOString());
}
