export enum Verdict {
  Pass = 'pass',
  Fail = 'fail',
  NotRun = 'not run'
}

export type Result = { id: number; name: string; verdict: Verdict; ms: number; shot: string | null; note: string };

const SECOND_MS = 1000;
const COLUMNS = ['#', 'journey', 'verdict', 'time', 'shot', 'note'] as const;

const timeOf = (result: Result): string => (result.verdict === Verdict.NotRun ? '-' : `${(result.ms / SECOND_MS).toFixed(1)} s`);

const rowOf = (result: Result): string[] => [String(result.id), result.name, result.verdict, timeOf(result), result.shot ?? '-', result.note];

export function tableOf(results: Result[], costUsd: number, capUsd: number): string {
  const rows = [[...COLUMNS], ...results.map(rowOf)];
  const widths = COLUMNS.map((_, column) => Math.max(...rows.map((row) => row[column].length)));
  const lines = rows.map((row) => row.map((cell, column) => cell.padEnd(widths[column])).join(' | '));
  const counts = [Verdict.Pass, Verdict.Fail, Verdict.NotRun].map((verdict) => `${results.filter((result) => result.verdict === verdict).length} ${verdict}`);

  return [lines[0], widths.map((width) => '-'.repeat(width)).join('-|-'), ...lines.slice(1), '', `${counts.join(', ')}. cost ${costUsd.toFixed(3)} USD of ${capUsd.toFixed(2)} USD`].join('\n');
}
