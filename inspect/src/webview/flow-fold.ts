import type { StepRect, Viewport } from '../host/flow-record';

export const RECORDED_CARD = { w: 960, h: 600 };
export const PHONE_MAX_WIDTH = 600;
const SCROLL_MARGIN_SHARE = 0.25;

export const foldOf = (viewport: Viewport): number => (viewport.w <= PHONE_MAX_WIDTH ? viewport.h : Math.min(viewport.h, (viewport.w * RECORDED_CARD.h) / RECORDED_CARD.w));

export const scrollNeeded = (rect: StepRect, scroll: number, viewport: Viewport): number | null => {
  const fold = foldOf(viewport);
  if (rect.y >= 0 && rect.y + rect.h <= fold) {
    return null;
  }
  const target = Math.max(0, Math.round(scroll + rect.y - fold * SCROLL_MARGIN_SHARE));

  return target === Math.round(scroll) ? null : target;
};

export type Placement = { scrollTo: number | null; rect: StepRect };

export function placement(rect: StepRect, scroll: number, viewport: Viewport): Placement {
  const top = rect.y + scroll;
  const wanted = scrollNeeded({ ...rect, y: top }, 0, viewport);
  const scrollTo = wanted !== null && scroll > 0 ? Math.min(wanted, Math.round(scroll)) : wanted;

  return scrollTo === null ? { scrollTo, rect: { ...rect, y: top } } : { scrollTo, rect: { ...rect, y: top - scrollTo } };
}
