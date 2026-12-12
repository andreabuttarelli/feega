import { Buy, aggregateOf } from '../swarm/verdict';
import type { Summary } from './swarm-engine';
import { reportMarkdown } from './swarm-report';

export const MAX_RUNS = 10;

export type PastRun = { at: number; names: string[]; yes: number; total: number; report: string };

export const runOf = (summary: Summary, at: number): PastRun => ({
  at,
  names: summary.personas.map((row) => row.persona.name),
  yes: aggregateOf(summary.personas.flatMap((row) => (row.verdict ? [row.verdict] : []))).buy[Buy.Yes],
  total: summary.personas.length,
  report: reportMarkdown(summary)
});

export const pushRun = (runs: PastRun[], run: PastRun): PastRun[] => [run, ...runs].slice(0, MAX_RUNS);

const isRun = (raw: unknown): raw is PastRun => {
  const run = raw as Record<string, unknown> | null;

  return typeof run === 'object' && run !== null && Number.isFinite(run.at) && Array.isArray(run.names) && run.names.every((name) => typeof name === 'string') && Number.isFinite(run.yes) && Number.isFinite(run.total) && typeof run.report === 'string';
};

export const parseRuns = (raw: unknown): PastRun[] => (Array.isArray(raw) ? raw.filter(isRun).slice(0, MAX_RUNS) : []);
