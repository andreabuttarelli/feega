import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { classifyFailure, formatTraceLine, parseTraceLine, type TraceEntry } from './trace';

export const TRACE_FILE = 'agent-traces.jsonl';

export const defaultTraceDir = (): string => join(homedir(), '.feega', 'traces');

const tracePath = (dir: string): string => join(dir, TRACE_FILE);

export const appendTrace = async (entry: TraceEntry, dir: string = defaultTraceDir()): Promise<TraceEntry> => {
  const stored: TraceEntry = {
    ...entry,
    failure: entry.failure ?? classifyFailure(entry)
  };

  await mkdir(dir, { recursive: true });
  await appendFile(tracePath(dir), `${formatTraceLine(stored)}\n`, 'utf8');

  return stored;
};

export const readTraces = async (dir: string = defaultTraceDir(), limit?: number): Promise<TraceEntry[]> => {
  const raw = await readFile(tracePath(dir), 'utf8').catch(() => null);
  if (raw === null) {
    return [];
  }

  const entries = raw
    .split('\n')
    .map(parseTraceLine)
    .filter((entry): entry is TraceEntry => entry !== null);

  if (limit === undefined) {
    return entries;
  }

  return entries.slice(-limit);
};
