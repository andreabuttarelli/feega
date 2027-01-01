import { DiffLine, type DiffRow } from './diff';

export enum RunStatus {
  Working = 'working',
  Review = 'review',
  Applying = 'applying',
  Conflict = 'conflict',
  Failed = 'failed'
}

export enum FileKind {
  Added = 'added',
  Modified = 'modified',
  Deleted = 'deleted'
}

export type RunFile = { path: string; kind: FileKind; added: number | null; removed: number | null; rows: DiffRow[] | null; cut: boolean };

export type Run = { id: string; chat: string | null; agent: string; branch: string; prompt: string; status: RunStatus; summary: string; files: RunFile[]; conflicts: string[]; note: string | null; pr: number | null; project?: string };

export enum Place {
  Main = 'main',
  Worktree = 'worktree'
}

export enum Activity {
  None = 'none',
  Idle = 'idle',
  Working = 'working'
}

export type Where = { place: Place; label: string; branch: string | null; activity: Activity; run: string | null };

export enum Outcome {
  Waiting = 'waiting',
  Applied = 'applied',
  Refused = 'refused'
}

export type Settled = { outcome: Outcome.Waiting | Outcome.Applied } | { outcome: Outcome.Refused; reason: string };

type Wire = Record<string, any>;

const WORKTREE_ID_CHARS = 4;
const SOURCE_SEPARATOR = '|';
const MAIN_LABEL = 'main checkout';
const STATUSES = new Set<string>(Object.values(RunStatus));
const KINDS = new Set<string>(Object.values(FileKind));
const MAX_NAMED = 3;

const DIFF_LINE: Record<string, DiffLine> = { context: DiffLine.Same, added: DiffLine.Added, removed: DiffLine.Removed };

const rowsOf = (diff: Wire): DiffRow[] => (diff.hunks ?? []).flatMap((hunk: Wire) => (hunk.lines ?? []).map((line: Wire) => ({ kind: DIFF_LINE[line.kind] ?? DiffLine.Same, text: String(line.text ?? '') })));

const fileOf = (file: Wire): RunFile => ({
  path: String(file.path),
  kind: KINDS.has(file.kind) ? file.kind : FileKind.Modified,
  added: file.diff ? Number(file.diff.added ?? 0) : null,
  removed: file.diff ? Number(file.diff.removed ?? 0) : null,
  rows: file.diff ? rowsOf(file.diff) : null,
  cut: file.diff?.truncated === true
});

export const runOfWire = (row: Wire): Run => ({
  id: String(row.id),
  ...(typeof row.project === 'string' && { project: row.project }),
  chat: typeof row.chat === 'string' ? row.chat : null,
  agent: String(row.agent ?? ''),
  branch: String(row.branch ?? ''),
  prompt: String(row.prompt ?? ''),
  status: STATUSES.has(row.status) ? row.status : RunStatus.Failed,
  summary: String(row.summary ?? ''),
  files: (row.files ?? []).map(fileOf),
  conflicts: (row.conflicts ?? []).map(String),
  note: typeof row.note === 'string' ? row.note : null,
  pr: typeof row.pr?.number === 'number' ? row.pr.number : null
});

export const runsOfWire = (rows: Wire[]): Run[] => rows.map(runOfWire);

export const worktreeName = (runId: string): string => `worktree ${runId.slice(runId.indexOf(SOURCE_SEPARATOR) + 1).slice(0, WORKTREE_ID_CHARS)}`;

export function whereOf(chat: string, runs: Run[]): Where {
  const run = runs.find((one) => one.chat === chat);
  if (!run) {
    return { place: Place.Main, label: MAIN_LABEL, branch: null, activity: Activity.None, run: null };
  }

  return { place: Place.Worktree, label: worktreeName(run.id), branch: run.branch, activity: run.status === RunStatus.Working ? Activity.Working : Activity.Idle, run: run.id };
}

export type Totals = { files: number; added: number; removed: number };

export const totalsOf = (run: Run): Totals => ({
  files: run.files.length,
  added: run.files.reduce((sum, file) => sum + (file.added ?? 0), 0),
  removed: run.files.reduce((sum, file) => sum + (file.removed ?? 0), 0)
});

export const REVIEWABLE: RunStatus[] = [RunStatus.Review, RunStatus.Conflict];

export const canDecide = (run: Run): boolean => REVIEWABLE.includes(run.status);

const namedList = (names: string[]): string => (names.length > MAX_NAMED ? `${names.slice(0, MAX_NAMED).join(', ')} and ${names.length - MAX_NAMED} more` : names.join(', '));

export function whyNot(run: Run): string | null {
  if (run.status === RunStatus.Conflict) {
    return run.conflicts.length > 0 ? `Your project changed ${namedList(run.conflicts)} since this started. It cannot be applied on its own. Open it on your computer.` : 'Your project changed since this started. It cannot be applied on its own. Open it on your computer.';
  }

  return run.status === RunStatus.Failed ? (run.note ?? 'The run stopped before it could be applied.') : null;
}

export function settledOf(runs: Run[], id: string): Settled {
  const run = runs.find((one) => one.id === id);
  if (!run) {
    return { outcome: Outcome.Applied };
  }

  const reason = whyNot(run);

  return run.status === RunStatus.Conflict || run.status === RunStatus.Failed ? { outcome: Outcome.Refused, reason: reason ?? '' } : { outcome: Outcome.Waiting };
}

export const withoutRun = (runs: Run[], id: string): Run[] => runs.filter((one) => one.id !== id);
