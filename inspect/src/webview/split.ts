export const DEFAULT_PAGES_SHARE = 0.35;

const ROW_PX = 24;
const MIN_PAGE_ROWS = 2;
const SEARCH_PX = 36;
const MIN_LAYERS_PX = 96;
const HANDLE_PX = 5;

export const minPagesPx = (): number => MIN_PAGE_ROWS * ROW_PX + SEARCH_PX;

export const maxPagesPx = (total: number): number => Math.max(minPagesPx(), total - MIN_LAYERS_PX - HANDLE_PX);

export const clampShare = (share: number, total: number): number => {
  if (total <= 0) {
    return DEFAULT_PAGES_SHARE;
  }

  return Math.min(maxPagesPx(total) / total, Math.max(minPagesPx() / total, share));
};
