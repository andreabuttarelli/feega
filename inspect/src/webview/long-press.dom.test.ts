import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LONG_PRESS_MS, longPress } from './long-press';

const pointer = (type: string, { pointerType = 'touch', ...at }: { pointerType?: string; clientY?: number } = {}) => Object.assign(new MouseEvent(type, { bubbles: true, clientX: 10, clientY: 20, ...at }), { pointerType, pointerId: 1 });

describe('a long press on a touch screen', () => {
  let root: HTMLElement;
  let row: HTMLElement;
  let menus: MouseEvent[];
  let clicks: number;
  let release: { destroy: () => void };

  beforeEach(() => {
    vi.useFakeTimers();
    root = document.createElement('div');
    row = document.createElement('button');
    root.append(row);
    document.body.append(root);
    menus = [];
    clicks = 0;
    row.addEventListener('contextmenu', (event) => menus.push(event as MouseEvent));
    row.addEventListener('click', () => (clicks += 1));
    release = longPress(root);
  });

  afterEach(() => {
    release.destroy();
    root.remove();
    vi.useRealTimers();
  });

  it('opens the context menu where the finger is and does not also click', () => {
    row.dispatchEvent(pointer('pointerdown'));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    row.dispatchEvent(pointer('pointerup'));
    row.click();

    expect(menus.map((event) => [event.clientX, event.clientY])).toEqual([[10, 20]]);
    expect(clicks).toBe(0);
  });

  it('leaves a tap, a scroll and a mouse alone', () => {
    row.dispatchEvent(pointer('pointerdown'));
    row.dispatchEvent(pointer('pointerup'));
    vi.advanceTimersByTime(LONG_PRESS_MS);

    row.dispatchEvent(pointer('pointerdown'));
    row.dispatchEvent(pointer('pointermove', { clientY: 60 }));
    vi.advanceTimersByTime(LONG_PRESS_MS);

    row.dispatchEvent(pointer('pointerdown', { pointerType: 'mouse' }));
    vi.advanceTimersByTime(LONG_PRESS_MS);
    row.click();

    expect(menus).toEqual([]);
    expect(clicks).toBe(1);
  });

  it('does not open a second menu when the system opened its own', () => {
    row.dispatchEvent(pointer('pointerdown'));
    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true }));
    vi.advanceTimersByTime(LONG_PRESS_MS);

    expect(menus).toHaveLength(1);
  });
});
