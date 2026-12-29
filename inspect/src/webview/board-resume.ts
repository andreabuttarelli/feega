import type { CanvasView } from './canvas-view';

export type BoardsAt = { open: string | null; views: Record<string, CanvasView> };

const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const viewOf = (raw: any): CanvasView | null => (finite(raw?.scale) && raw.scale > 0 && finite(raw.x) && finite(raw.y) ? { scale: raw.scale, x: raw.x, y: raw.y } : null);

export const emptyBoardsAt = (): BoardsAt => ({ open: null, views: {} });

export const withOpen = (at: BoardsAt, open: string | null): BoardsAt => ({ ...at, open });

export const withView = (at: BoardsAt, board: string, view: CanvasView): BoardsAt => ({ ...at, views: { ...at.views, [board]: view } });

export function forgetBoards(at: BoardsAt, existing: string[]): BoardsAt {
  const views = Object.fromEntries(Object.entries(at.views).filter(([board]) => existing.includes(board)));

  return { open: at.open !== null && existing.includes(at.open) ? at.open : null, views };
}

export enum BoardRestore {
  Replace = 'replace',
  Keep = 'keep',
  Opened = 'opened'
}

const RESTORED: Record<BoardRestore, (saved: BoardsAt, current: BoardsAt) => BoardsAt> = {
  [BoardRestore.Replace]: (saved) => saved,
  [BoardRestore.Keep]: (_, current) => current,
  [BoardRestore.Opened]: (saved, current) => ({ open: current.open, views: { ...saved.views, ...current.views } })
};

export const boardsAfterRestore = (saved: BoardsAt, current: BoardsAt, mode: BoardRestore): BoardsAt => RESTORED[mode](saved, current);

export const firstRestore = (project: string, open: string | null): BoardRestore | null => (project === '' && open !== null ? BoardRestore.Opened : null);

export function parseBoardsAt(raw: unknown): BoardsAt {
  const source = raw as { open?: unknown; views?: Record<string, unknown> } | null | undefined;
  const views = Object.entries(source?.views ?? {}).flatMap(([board, view]) => {
    const parsed = viewOf(view);

    return parsed ? [[board, parsed] as const] : [];
  });

  return { open: typeof source?.open === 'string' ? source.open : null, views: Object.fromEntries(views) };
}
