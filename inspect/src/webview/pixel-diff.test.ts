import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { diffPixels } from './pixel-diff';
import { diffPixels as firstVersion } from './pixel-diff.reference';
import { GOLDEN, pairs } from './pixel-diff.fixtures';

const LONG_MS = 120_000;

const digest = (data: Uint8ClampedArray) => createHash('sha256').update(data).digest('hex').slice(0, 16);

describe('pixel diff', () => {
  for (const pair of pairs()) {
    it(`${pair.name}: same result as the first version`, { timeout: LONG_MS }, () => {
      const old = firstVersion(pair.before, pair.after);
      const now = diffPixels(pair.before, pair.after);

      expect(now.changed).toBe(old.changed);
      expect(now.share).toBe(old.share);
      expect([now.overlay.width, now.overlay.height]).toEqual([old.overlay.width, old.overlay.height]);
      expect(Buffer.from(now.overlay.data).equals(Buffer.from(old.overlay.data))).toBe(true);
    });

    it(`${pair.name}: matches the recorded output`, () => {
      const now = diffPixels(pair.before, pair.after);

      expect({ changed: now.changed, digest: digest(now.overlay.data) }).toEqual(GOLDEN[pair.name]);
    });
  }

  it('reads pictures whose bytes do not start on a pixel boundary', () => {
    const [pair] = pairs().filter((each) => each.name === 'small text change');
    const shiftedBytes = (picture: typeof pair.before) => {
      const buffer = new ArrayBuffer(picture.data.length + 1);
      const view = new Uint8ClampedArray(buffer, 1, picture.data.length);
      view.set(picture.data);

      return { ...picture, data: view };
    };

    const now = diffPixels(shiftedBytes(pair.before), shiftedBytes(pair.after));

    expect({ changed: now.changed, digest: digest(now.overlay.data) }).toEqual(GOLDEN[pair.name]);
  });
});
