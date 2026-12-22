export enum SentKind {
  File = 'file',
  Board = 'board',
  Page = 'page',
  Element = 'element'
}

export type SentChip = { kind: SentKind; label: string };

const MENTION = /^@(\S+)( \(.*\))?$/;
const BOARD = /^Board: (.+) \(.+\)$/m;
const PAGE = /^Page: (.+) \(.*\)$/m;
const SOURCE = /^source: (.+?):(\d+):\d+$/m;
const PARAGRAPH = '\n\n';

const baseName = (path: string): string => path.split('/').at(-1) ?? path;

const contextChips = (context: string | null): SentChip[] => {
  if (context === null) {
    return [];
  }

  const board = context.match(BOARD);
  if (board) {
    return [{ kind: SentKind.Board, label: board[1] }];
  }

  const page = context.match(PAGE);
  if (page) {
    return [{ kind: SentKind.Page, label: page[1] }];
  }

  const source = context.match(SOURCE);

  return source ? [{ kind: SentKind.Element, label: `${baseName(source[1])}:${source[2]}` }] : [];
};

export const sentOf = (text: string, context: string | null): { chips: SentChip[]; text: string } => {
  const parts = text.split(PARAGRAPH);
  const mentions = parts.findIndex((part) => !MENTION.test(part));
  const count = mentions === -1 ? parts.length : mentions;
  const files = parts.slice(0, count).map((part): SentChip => ({ kind: SentKind.File, label: baseName(part.match(MENTION)![1]) }));

  return { chips: [...contextChips(context), ...files], text: parts.slice(count).join(PARAGRAPH) };
};

export const sentText = (text: string, files: { name: string; path: string }[]): string => [...files.map((file) => `@${file.path}`), text].join(PARAGRAPH);
