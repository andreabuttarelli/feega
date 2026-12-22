import { describe, expect, it } from 'vitest';
import { labelRoom } from './board-label';

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });

describe('labelRoom', () => {
  it('lets a name run past its item when nothing is next to it', () => {
    const one = box(0, 100, 80, 80);

    expect(labelRoom(one, [one])).toBeNull();
  });

  it('stops a name at the item on its right', () => {
    const one = box(0, 100, 80, 80);

    expect(labelRoom(one, [one, box(200, 100, 80, 80)])).toBe(192);
  });

  it('never gives a name less room than its own item', () => {
    const one = box(0, 100, 80, 80);

    expect(labelRoom(one, [one, box(84, 100, 80, 80)])).toBe(80);
  });

  it('ignores items that sit above or below the name', () => {
    const one = box(0, 100, 80, 80);

    expect(labelRoom(one, [one, box(200, 400, 80, 80), box(200, 0, 80, 20)])).toBeNull();
  });

  it('ignores items on its left', () => {
    const one = box(300, 100, 80, 80);

    expect(labelRoom(one, [box(0, 100, 80, 80), one])).toBeNull();
  });
});
