export const ROW_PX = 26;

export const WINDOW_FROM_ROWS = 300;

const OVERSCAN_ROWS = 12;

export type TreeView = { top: number; height: number };

export function rowRange({ top, height }: TreeView, total: number): { first: number; last: number } {
  const first = Math.max(0, Math.floor(top / ROW_PX) - OVERSCAN_ROWS);
  const last = Math.min(total, Math.ceil((top + height) / ROW_PX) + OVERSCAN_ROWS);

  return { first: Math.min(first, total), last };
}

export const scrolledTo = (row: number, offset: number, height: number): number => Math.max(0, offset + row * ROW_PX - height / 2);
