export enum RefKind {
  Number = 'number',
  Commit = 'commit',
  Name = 'name'
}

export type Found = { token: string; start: number; end: number };

const NUMBER = /^#\d{1,5}$/;
const COMMIT = /^[0-9a-f]{7,40}$/;
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9._-]+)*$/;
const NAME_MAX = 200;
const PROSE = /(?<![\w&/#.:@-])(?:(#\d{1,5})(?![\w-])|([0-9a-f]{7,40})(?![\w/.-])|([A-Za-z0-9][\w.-]*(?:\/[\w.-]+)+)(?![\w/]))/g;
const FILE_ENDING = /\.[A-Za-z][A-Za-z0-9]{0,7}$/;
const HAS_DIGIT = /\d/;

export function safeToken(token: string): RefKind | null {
  if (NUMBER.test(token)) {
    return RefKind.Number;
  }
  if (COMMIT.test(token)) {
    return RefKind.Commit;
  }
  const plain = NAME.test(token) && token.length <= NAME_MAX && !token.includes('..') && !token.endsWith('.') && !token.endsWith('.lock');

  return plain ? RefKind.Name : null;
}

export const codeToken = (code: string): string | null => (safeToken(code) === null ? null : code);

export function proseTokens(text: string): Found[] {
  const found: Found[] = [];
  for (const match of text.matchAll(PROSE)) {
    const [token, number, commit, name] = match;
    const wanted = number !== undefined || (commit !== undefined && HAS_DIGIT.test(commit)) || (name !== undefined && !FILE_ENDING.test(name) && safeToken(name) !== null);
    if (wanted) {
      found.push({ token, start: match.index!, end: match.index! + token.length });
    }
  }

  return found;
}

export enum RefType {
  Pull = 'pull',
  Issue = 'issue',
  Branch = 'branch',
  Worktree = 'worktree',
  Commit = 'commit'
}

export type RefFact = { type: RefType; title: string | null };

export type RefCard = { token: string; type: RefType; title: string; state: string | null; author: string | null; files: string[]; url: string | null; fork: string | null };

export type RefSee = { token: string; rev: string | null; path: string | null; reason: string | null };
