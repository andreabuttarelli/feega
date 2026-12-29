import type { Board } from '../../../packages/boards/src/model';

export enum BoardsRefusal {
  NoConnection = 'no_connection',
  NotFound = 'board_not_found',
  TooLarge = 'file_too_large'
}

export type BoardSummary = { id: string; title: string; count: number; picture: string | null };

export type BoardsProject = { name: string; edit: string | null };

export type BoardList = { project: BoardsProject; boards: BoardSummary[] };

export type Shot = { picture: string | null; older: boolean };

export type OpenBoard = { project: BoardsProject; board: Board; shots: Record<string, Shot>; tooLarge: string[] };

export type BoardSources = { files: Record<string, string> };

export const BOARDS_API = '/api/cloud/boards';

export const boardFileUrl = (project: string, board: string, item: string): string => `${BOARDS_API}/${board}/files/${item}?${new URLSearchParams({ project })}`;
