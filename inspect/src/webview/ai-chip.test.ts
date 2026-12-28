import { describe, expect, it } from 'vitest';
import { chipView } from './ai-chip';

const HEAD = 'Board: Music directions (music-directions)';

describe('the chip of a board in the composer', () => {
  it('names the one frame that is selected, not the board', () => {
    const view = chipView(`${HEAD}\nselected:\n- frame-a (frame) "Night" at 0,0 size 390x844`);

    expect([view?.name, view?.place]).toEqual(['Night', 'Music directions']);
  });

  it('stays the board when nothing or several are selected', () => {
    expect(chipView(`${HEAD}\nselected: none (3 items on the board)`)?.name).toBe('Board');
    expect(chipView(`${HEAD}\nselected:\n- a (frame) "A" at 0,0 size 1x1\n- b (frame) "B" at 0,0 size 1x1`)?.name).toBe('Board');
  });
});
