import { describe, expect, it } from 'vitest';
import { PICTURE_CACHE_MAX, cachedPicture, forgetPicture, pictureCacheSize, rememberPicture } from './picture-cache';

const entry = (uri: string) => Promise.resolve({ uri });

describe('picture cache', () => {
  it('drops the oldest picture when it grows past the cap', () => {
    for (let at = 0; at < PICTURE_CACHE_MAX + 2; at += 1) {
      rememberPicture(`picture-${at}`, entry(`file://${at}`));
    }

    expect(pictureCacheSize()).toBe(PICTURE_CACHE_MAX);
    expect(cachedPicture('picture-0')).toBeUndefined();
    expect(cachedPicture('picture-1')).toBeUndefined();
    expect(cachedPicture('picture-2')).toBeDefined();
    forgetPicture('picture-2');
    expect(pictureCacheSize()).toBe(PICTURE_CACHE_MAX - 1);
  });

  it('keeps a recently used picture when the cap is reached', async () => {
    rememberPicture('recent', entry('file://recent'));
    for (let at = 0; at < PICTURE_CACHE_MAX - 1; at += 1) {
      rememberPicture(`other-${at}`, entry(`file://other-${at}`));
    }
    expect(await cachedPicture('recent')).toEqual({ uri: 'file://recent' });
    rememberPicture('newest', entry('file://newest'));
    expect(cachedPicture('recent')).toBeDefined();
    expect(cachedPicture('other-0')).toBeUndefined();
  });
});
