import { describe, expect, it } from 'vitest';
import { restsNow } from './frame-rest';

const KEYS = ['/::desktop', '/::tablet', '/::phone'];
const resting = (awake: Parameters<typeof restsNow>[1]) => KEYS.filter((key) => restsNow(key, awake));

describe('device frames that are not in use rest', () => {
  it('only the active frame runs its animations', () => {
    expect(resting({ active: '/::desktop', hovered: null, waking: false, playing: false, moving: false })).toEqual(['/::tablet', '/::phone']);
  });

  it('the frame under the pointer wakes too', () => {
    expect(resting({ active: '/::desktop', hovered: '/::phone', waking: false, playing: false, moving: false })).toEqual(['/::tablet']);
  });

  it('a file change wakes every frame for a while', () => {
    expect(resting({ active: '/::desktop', hovered: null, waking: true, playing: false, moving: false })).toEqual([]);
  });

  it('while the site plays, every frame rests, the active one too', () => {
    expect(resting({ active: '/::desktop', hovered: '/::phone', waking: true, playing: true, moving: false })).toEqual(KEYS);
  });

  it('while the canvas pans or zooms, every frame rests, the active and hovered ones too', () => {
    expect(resting({ active: '/::desktop', hovered: '/::phone', waking: false, playing: false, moving: true })).toEqual(KEYS);
  });

  it('the frames wake again when the canvas stops moving', () => {
    expect(resting({ active: '/::desktop', hovered: '/::phone', waking: false, playing: false, moving: false })).toEqual(['/::tablet']);
  });
});
