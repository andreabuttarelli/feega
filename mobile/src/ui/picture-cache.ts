export const PICTURE_CACHE_MAX = 8;

export type PictureEntry = { uri: string };

const known = new Map<string, Promise<PictureEntry>>();

const touch = (key: string, value: Promise<PictureEntry>): void => {
  known.delete(key);
  known.set(key, value);
};

export function cachedPicture(key: string): Promise<PictureEntry> | undefined {
  const found = known.get(key);
  if (found) {
    touch(key, found);
  }

  return found;
}

export function rememberPicture(key: string, asked: Promise<PictureEntry>): void {
  touch(key, asked);
  while (known.size > PICTURE_CACHE_MAX) {
    const oldest = known.keys().next().value;
    if (oldest === undefined) {
      break;
    }
    known.delete(oldest);
  }
}

export function forgetPicture(key: string): void {
  known.delete(key);
}

export const pictureCacheSize = (): number => known.size;
