import type { ChatBox, SeatBox } from './project-menu';

export type CutBox = SeatBox & { corners: [number, number, number, number] };

const OPEN = '[role="dialog"], [role="menu"], [role="listbox"], .fmenu, [data-testid="publish-panel"]';
const FLOOR = '.hole, .view-area, .chat-divider';
const SAMPLES = [0.1, 0.5, 0.9];
const BIG_PX = 99999;

const holds = (box: SeatBox, x: number, y: number): boolean => x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;

const crosses = (element: Element, box: SeatBox): boolean => {
  const { left, top, right, bottom } = element.getBoundingClientRect();

  return right > left && bottom > top && left < box.x + box.w && right > box.x && top < box.y + box.h && bottom > box.y;
};

const isFloor = (element: Element, hole: Element): boolean => element.contains(hole) || element.closest(FLOOR) !== null || element.matches('.chat-shell');

const hasOpenOver = (box: SeatBox): boolean => [...document.querySelectorAll(OPEN)].some((one) => crosses(one, box) && one.checkVisibility({ visibilityProperty: true }));

const meet = (one: CutBox, other: CutBox): CutBox[] => {
  const [x, y] = [Math.max(one.x, other.x), Math.max(one.y, other.y)];
  const [right, bottom] = [Math.min(one.x + one.w, other.x + other.w), Math.min(one.y + one.h, other.y + other.h)];
  if (right <= x || bottom <= y) {
    return [];
  }
  const radius = (corner: number, atX: (box: CutBox) => boolean, atY: (box: CutBox) => boolean) =>
    Math.max(0, ...[one, other].filter((box) => atX(box) && atY(box)).map((box) => box.corners[corner]));
  const [left, top] = [(box: CutBox) => box.x === x, (box: CutBox) => box.y === y];
  const [end, foot] = [(box: CutBox) => box.x + box.w === right, (box: CutBox) => box.y + box.h === bottom];

  return [{ x, y, w: right - x, h: bottom - y, corners: [radius(0, left, top), radius(1, end, top), radius(2, end, foot), radius(3, left, foot)] }];
};

export const cutBoxes = (chats: ChatBox[]): CutBox[] =>
  chats.reduce<CutBox[]>((boxes, { r, ...at }) => {
    const box: CutBox = { ...at, corners: [r, r, r, r] };

    return [...boxes, box, ...boxes.flatMap((other) => meet(other, box))];
  }, []);

const drawn = ({ x, y, w, h, corners: [a, b, c, d] }: CutBox): string =>
  `M${x + a} ${y}h${w - a - b}a${b} ${b} 0 0 1 ${b} ${b}v${h - b - c}a${c} ${c} 0 0 1 ${-c} ${c}h${c + d - w}a${d} ${d} 0 0 1 ${-d} ${-d}v${a + d - h}a${a} ${a} 0 0 1 ${a} ${-a}z`;

export const cutPath = (boxes: CutBox[]): string => `path(evenodd, "M0 0H${BIG_PX}V${BIG_PX}H0z${boxes.map(drawn).join('')}")`;

export const chatAt = (chats: SeatBox[], x: number, y: number): boolean => chats.some((chat) => holds(chat, x, y));

export const clearChats = (chats: ChatBox[]): ChatBox[] => chats.filter((chat) => !hasOpenOver(chat));

export const opensOver = (box: SeatBox, hole: Element, chats: ChatBox[]): boolean =>
  hasOpenOver(box) ||
  SAMPLES.some((across) =>
    SAMPLES.some((down) => {
      const [x, y] = [box.x + box.w * across, box.y + box.h * down];
      const found = chatAt(chats, x, y) ? null : document.elementFromPoint(x, y);

      return found !== null && !isFloor(found, hole);
    })
  );
