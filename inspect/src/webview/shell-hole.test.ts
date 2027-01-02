import { expect, it } from 'vitest';
import { chatAt, cutBoxes, cutPath } from './shell-hole';

const CHAT = { x: 100, y: 50, w: 380, h: 500, r: 14 };

it('the page lets the pointer through only where a chat floats', () => {
  expect([chatAt([CHAT], 100, 50), chatAt([CHAT], 479, 549)]).toEqual([true, true]);
  expect([chatAt([CHAT], 99, 50), chatAt([CHAT], 480, 300), chatAt([], 200, 200)]).toEqual([false, false, false]);
});

it('the cut follows the rounded edge of the chat and closes on itself', () => {
  expect(cutPath(cutBoxes([CHAT]))).toContain('M114 50h352a14 14 0 0 1 14 14v472a14 14 0 0 1 -14 14h-352a14 14 0 0 1 -14 -14v-472a14 14 0 0 1 14 -14z');
});

it('the page stays open where floating chats lie on each other', () => {
  const other = { x: 300, y: 200, w: 380, h: 500, r: 20 };
  const third = { x: 320, y: 220, w: 100, h: 100, r: 8 };
  const holesAt = (x: number, y: number) => cutBoxes([CHAT, other, third]).filter((box) => chatAt([box], x, y)).length;

  expect([holesAt(150, 100), holesAt(310, 210), holesAt(350, 250)].map((holes) => holes % 2)).toEqual([1, 1, 1]);
  expect(cutBoxes([CHAT, other])[2]).toEqual({ x: 300, y: 200, w: 180, h: 350, corners: [20, 0, 14, 0] });
});
