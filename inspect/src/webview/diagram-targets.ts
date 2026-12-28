import { codeRef } from './file-ref';

export enum TargetKind {
  File = 'file',
  Board = 'board'
}

export type Target = { kind: TargetKind.File; path: string; line?: number } | { kind: TargetKind.Board; id: string };

export type Known = { file: (path: string) => string | null | undefined; board: (id: string) => boolean };

const BOARD_TOKEN = /^board:([\w-]+)$/;
const TRIMMED = /^[("'`[]+|[)"'`\],;.!?]+$/g;
const SPLIT = /[\s<>]+/;

const tokensOf = (label: string): string[] => label.split(SPLIT).map((token) => token.replace(TRIMMED, '')).filter(Boolean);

export const pathsIn = (label: string): string[] => tokensOf(label).flatMap((token) => codeRef(token)?.path ?? []);

export function targetOf(label: string, known: Known): Target | null {
  for (const token of tokensOf(label)) {
    const board = BOARD_TOKEN.exec(token)?.[1];
    if (board && known.board(board)) {
      return { kind: TargetKind.Board, id: board };
    }
    const ref = codeRef(token);
    const resolved = ref && known.file(ref.path);
    if (ref && typeof resolved === 'string') {
      return { kind: TargetKind.File, path: resolved, ...(ref.line === undefined ? {} : { line: ref.line }) };
    }
  }

  return null;
}
