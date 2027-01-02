import { expect, it } from 'vitest';
import { besideChats } from './shell-hole';

const AREA = { x: 718, y: 44, w: 718, h: 818 };

it('the page of the other project sits beside a chat that floats over the content', () => {
  expect(besideChats(AREA, [{ x: 730, y: 210, w: 380, h: 640 }])).toEqual({ x: 1118, y: 44, w: 318, h: 818 });
  expect(besideChats(AREA, [{ x: 1040, y: 210, w: 380, h: 640 }])).toEqual({ x: 718, y: 44, w: 314, h: 818 });
  expect(besideChats(AREA, [{ x: 300, y: 210, w: 380, h: 640 }])).toEqual(AREA);
});

it('the page keeps the whole content when the chats leave it too little room', () => {
  expect(besideChats(AREA, [{ x: 900, y: 210, w: 380, h: 640 }])).toEqual(AREA);
});
