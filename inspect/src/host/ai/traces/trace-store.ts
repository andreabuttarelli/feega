import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { classifyFailure, formatTraceLine, parseTraceLine, type TraceEntry } from './trace';

export const TRACE_DIR = '.feega/traces';
export const TRACE_FILE = 'agent-traces.jsonl';

const tracePath = (root: string): string => join(root, TRACE_DIR, TRACE_FILE);

export const appendTrace = async (root: string, entry: TraceEntry): Promise<TraceEntry> => {
  const stored: TraceEntry = {
    ...entry,
    failure: entry.failure ?? classifyFailure(entry)
  };

  await mkdir(join(root, TRACE_DIR), { recursive: true });
  await appendFile(tracePath(root), `${formatTraceLine(stored)}\n`, 'utf8');

  return stored;
};

export const readTraces = async (root: string, limit?: number): Promise<TraceEntry[]> => {
  const raw = await readFile(tracePath(root), 'utf8').catch(() => null);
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
