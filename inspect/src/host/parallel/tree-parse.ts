import type { FileStat } from '../../messages';

export type ParsedTree = { path: string; head: string; branch: string | null; prunable: boolean };

const BRANCH_REF = 'refs/heads/';
const BINARY_COUNT = '-';

const valueOf = (lines: string[], key: string): string | undefined => lines.find((line) => line.startsWith(`${key} `))?.slice(key.length + 1);

export function parseTrees(out: string): ParsedTree[] {
  return out
    .split('\n\n')
    .map((block) => block.split('\n').filter(Boolean))
    .filter((lines) => lines.length > 0)
    .map((lines) => ({
      path: valueOf(lines, 'worktree') ?? '',
      head: valueOf(lines, 'HEAD') ?? '',
      branch: valueOf(lines, 'branch')?.replace(BRANCH_REF, '') ?? null,
      prunable: lines.some((line) => line.startsWith('prunable'))
    }));
}

const countOf = (text: string): number | null => (text === BINARY_COUNT ? null : Number(text));

export function parseNumstat(out: string): FileStat[] {
  return out
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [added, removed, ...path] = line.split('\t');

      return { path: path.join('\t'), added: countOf(added), removed: countOf(removed) };
    });
}
