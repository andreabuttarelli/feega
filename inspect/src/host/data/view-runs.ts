import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { BlockRun } from './dashboard-run';

const RUNS_FILE = join('.feega', 'cache', 'view-runs.json');
const JSON_INDENT = 2;

export type ViewRun = { rows: number | null; ms: number; error?: string };

export type ViewRuns = Record<string, ViewRun>;

const summary = (blocks: { ran: BlockRun }[]): ViewRun => {
  const measured = blocks.map((block) => block.ran.rows).filter((rows): rows is number => rows !== null);
  const error = blocks.find((block) => block.ran.error)?.ran.error;

  return { rows: measured.length ? measured.reduce((a, b) => a + b, 0) : null, ms: Math.max(0, ...blocks.map((block) => block.ran.ms)), ...(error && { error }) };
};

export function viewRuns(root: string) {
  const file = join(root, RUNS_FILE);

  async function read(): Promise<ViewRuns> {
    try {
      return JSON.parse(await readFile(file, 'utf8')) as ViewRuns;
    } catch {
      return {};
    }
  }

  async function record(id: string, blocks: { ran: BlockRun }[]): Promise<void> {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ ...(await read()), [id]: summary(blocks) }, null, JSON_INDENT));
  }

  return { read, record };
}
