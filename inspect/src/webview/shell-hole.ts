import { EDGE } from './chat-panels';
import type { SeatBox } from './project-menu';

const OPEN = '[role="dialog"], [role="menu"], [role="listbox"], .fmenu, [data-testid="publish-panel"]';
const FLOOR = '.hole, .view-area, .chat-divider, [data-testid="chat-panels"]';
const SAMPLES = [0.1, 0.5, 0.9];
const PAGE_MIN_PX = 300;

export const besideChats = (area: SeatBox, chats: SeatBox[]): SeatBox =>
  chats.reduce((box, chat) => {
    const right = box.x + box.w;
    const apart = chat.x >= right || chat.x + chat.w <= box.x || chat.y >= box.y + box.h || chat.y + chat.h <= box.y;
    if (apart) {
      return box;
    }
    const before = { ...box, w: chat.x - EDGE - box.x };
    const start = chat.x + chat.w + EDGE;
    const after = { ...box, x: start, w: right - start };
    const wider = before.w > after.w ? before : after;

    return wider.w < PAGE_MIN_PX ? box : wider;
  }, area);

const crosses = (element: Element, box: SeatBox): boolean => {
  const { left, top, right, bottom } = element.getBoundingClientRect();

  return right > left && bottom > top && left < box.x + box.w && right > box.x && top < box.y + box.h && bottom > box.y;
};

const isFloor = (element: Element, hole: Element): boolean => element.contains(hole) || element.closest(FLOOR) !== null || element.matches('.chat-shell');

export const opensOver = (box: SeatBox, hole: Element): boolean => {
  const open = [...document.querySelectorAll(OPEN)].some((one) => !one.closest('.view-area') && crosses(one, box) && one.checkVisibility({ visibilityProperty: true }));
  if (open) {
    return true;
  }

  return SAMPLES.some((across) =>
    SAMPLES.some((down) => {
      const found = document.elementFromPoint(box.x + box.w * across, box.y + box.h * down);

      return found !== null && !isFloor(found, hole);
    })
  );
};
