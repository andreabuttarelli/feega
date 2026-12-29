import { describe, expect, it } from 'vitest';
import { BAR_GAP, BAR_HEIGHT, barLift, listInset } from './float-bar';

describe('barLift', () => {
  it('rests on the home indicator when the keyboard is closed', () => {
    expect(barLift({ safeBottom: 34, keyboard: 0 })).toBe(34);
  });

  it('keeps a gap above a device with no home indicator', () => {
    expect(barLift({ safeBottom: 0, keyboard: 0 })).toBe(BAR_GAP);
  });

  it('rises with the keyboard and leaves the gap', () => {
    expect(barLift({ safeBottom: 34, keyboard: 300 })).toBe(300 + BAR_GAP);
  });
});

describe('listInset', () => {
  it('keeps the last row clear of the bar and its fade', () => {
    const bar = BAR_HEIGHT + barLift({ safeBottom: 34, keyboard: 0 });

    expect(listInset({ safeBottom: 34, keyboard: 0 })).toBeGreaterThan(bar);
  });

  it('grows with the keyboard', () => {
    expect(listInset({ safeBottom: 34, keyboard: 300 })).toBeGreaterThan(listInset({ safeBottom: 34, keyboard: 0 }));
  });
});

describe('listInset with a note above the bar', () => {
  it('keeps the last row clear of the note too', () => {
    const room = { safeBottom: 34, keyboard: 0 };

    expect(listInset(room, 52)).toBe(listInset(room) + 52);
  });
});
