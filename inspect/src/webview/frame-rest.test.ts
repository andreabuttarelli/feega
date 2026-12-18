import { describe, expect, it } from 'vitest';
import { restsNow } from './frame-rest';

const KEYS = ['/::desktop', '/::tablet', '/::phone'];
const resting = (awake: Parameters<typeof restsNow>[1]) => KEYS.filter((key) => restsNow(key, awake));

describe('device frames that are not in use rest', () => {
  it('only the active frame runs its animations', () => {
    expect(resting({ active: '/::desktop', hovered: null, waking: false })).toEqual(['/::tablet', '/::phone']);
  });

  it('the frame under the pointer wakes too', () => {
    expect(resting({ active: '/::desktop', hovered: '/::phone', waking: false })).toEqual(['/::tablet']);
  });

  it('a file change wakes every frame for a while', () => {
    expect(resting({ active: '/::desktop', hovered: null, waking: true })).toEqual([]);
  });
});
