import type { BoardRole } from '../../../packages/share-protocol/src/board-room';
import type { Board, Placement } from '../../../packages/boards/src/model';
import type { BoardEdits, Conflict } from './edits';

export enum BoardsRefusal {
  NoConnection = 'no_connection',
  NotFound = 'board_not_found',
  TooLarge = 'file_too_large',
  Forbidden = 'forbidden',
  Invalid = 'invalid_edit',
  Owned = 'open_in_cloud',
  Busy = 'busy',
  TooOften = 'too_often',
  Secret = 'secret'
}

export enum Editing {
  Here = 'here',
  InCloud = 'in-cloud',
  Off = 'off'
}

export type BoardSummary = { id: string; title: string; count: number; picture: string | null };

export type BoardsProject = { name: string; edit: string | null };

export type BoardList = { project: BoardsProject; boards: BoardSummary[] };

export type Shot = { picture: string | null; older: boolean };

export type EditFacts = { how: Editing.Here | Editing.Off; versions: Record<string, string>; raw: Record<string, string> } | { how: Editing.InCloud };

export type OpenBoard = { project: BoardsProject; board: Board; shots: Record<string, Shot>; tooLarge: string[]; editing?: EditFacts };

export type SaveAsk = { edits: BoardEdits; contents: Record<string, string>; have: Record<string, string> };

export type SavedBoard = { title: string; items: Placement[]; versions: Record<string, string>; contents: Record<string, string>; conflicts: Conflict[] };

export type BoardSources = { files: Record<string, string> };

export const BOARDS_API = '/api/cloud/boards';

export const boardFileUrl = (project: string, board: string, item: string): string => `${BOARDS_API}/${board}/files/${item}?${new URLSearchParams({ project })}`;

export type BoardTicket = { url: string; token: string; role: BoardRole };
