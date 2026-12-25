import { describe, expect, it, vi } from 'vitest';
import { cardRects } from './card-rects.svelte';

const CARD = '/::desktop';
const box = { x: 1, y: 2, width: 3, height: 4 };
const at = (selector: string) => ({ card: CARD, slot: selector, target: { selector } });

describe('marks that follow their element', () => {
  it('asks once for each element and lets go of the ones no longer marked', () => {
    const track = vi.fn();
    const rects = cardRects(track);

    rects.follow('check', [at('a'), at('b')]);
    rects.follow('check', [at('b')]);

    expect(track.mock.calls).toEqual([
      [CARD, 'check|a', { selector: 'a' }],
      [CARD, 'check|b', { selector: 'b' }],
      [CARD, 'check|a', null]
    ]);
  });

  it('gives the last place heard, and none after letting go', () => {
    const rects = cardRects(vi.fn());
    rects.follow('check', [at('a')]);

    rects.moved(CARD, 'check|a', box);
    expect(rects.of('check', CARD, 'a')).toEqual(box);

    rects.follow('check', []);
    rects.moved(CARD, 'check|a', box);
    expect(rects.of('check', CARD, 'a')).toBeUndefined();
  });

  it('keeps one kind of mark when another lets go', () => {
    const track = vi.fn();
    const rects = cardRects(track);
    rects.follow('check', [at('a')]);
    rects.follow('agent', []);

    expect(track).toHaveBeenCalledTimes(1);
  });

  it('follows the new element when a mark points elsewhere', () => {
    const track = vi.fn();
    const rects = cardRects(track);
    rects.follow('agent', [{ card: CARD, slot: 'lead', target: { selector: 'a' } }]);
    rects.follow('agent', [{ card: CARD, slot: 'lead', target: { selector: 'b' } }]);

    expect(track).toHaveBeenLastCalledWith(CARD, 'agent|lead', { selector: 'b' });
  });
});
