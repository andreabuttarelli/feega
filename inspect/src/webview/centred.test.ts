import { expect, it } from 'vitest';
import { shiftOf } from './centred';

it('keeps a card inside the chat that clips it, not only inside the window', () => {
  const chat = { left: 52, right: 588 };

  expect(shiftOf({ left: 396, right: 716 }, chat)).toBe(-136);
  expect(shiftOf({ left: 20, right: 340 }, chat)).toBe(40);
  expect(shiftOf({ left: 100, right: 420 }, chat)).toBe(0);
});
