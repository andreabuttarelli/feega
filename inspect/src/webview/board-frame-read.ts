import { frameUrlOf } from './board-frame';
import type { Board } from '../../../packages/boards/src/model';

export enum FrameReadKind {
  Live = 'live',
  Missing = 'missing'
}

export type FrameRead = { kind: FrameReadKind.Live; url: string } | { kind: FrameReadKind.Missing; reason: string };

export const NO_FRAME = 'This direction is gone.';
export const NO_FRAME_URL = 'The app is not running, so this direction cannot be shown.';

export const frameRefOf = (board: string, item: string): string => `${board}/${item}`;

export const splitFrameRef = (ref: string): { board: string; item: string } => {
  const at = ref.indexOf('/');

  return { board: ref.slice(0, at), item: ref.slice(at + 1) };
};

export function readFrame(ref: string, boards: Board[], base: string | null): FrameRead {
  const { board, item } = splitFrameRef(ref);
  const found = boards.find((one) => one.id === board)?.items.find((one) => one.id === item);
  if (!found) {
    return { kind: FrameReadKind.Missing, reason: NO_FRAME };
  }
  const url = frameUrlOf(base, board, found);

  return url ? { kind: FrameReadKind.Live, url } : { kind: FrameReadKind.Missing, reason: NO_FRAME_URL };
}

export const frameName = (ref: string, boards: Board[]): string => {
  const { board, item } = splitFrameRef(ref);

  return boards.find((one) => one.id === board)?.items.find((one) => one.id === item)?.name ?? 'direction';
};
