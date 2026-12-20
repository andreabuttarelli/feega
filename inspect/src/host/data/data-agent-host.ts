import { readdir, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { BlockSourceKind } from './spec-kit';
import type { Candidate, ViewHealth } from './data-agent';
import { dashboardStore } from './dashboard-store';

const DATA_DIRS = ['content', 'data'];
const FORMATS: Record<string, Candidate['format']> = { '.json': 'json', '.csv': 'csv' };

export function dataFacts(root: string) {
  const store = dashboardStore(root);

  async function filePaths(id: string): Promise<string[]> {
    const read = await store.read(id);

    return read.ok ? read.dashboard.blocks.flatMap((block) => ('source' in block && block.source?.kind === BlockSourceKind.File ? [block.source.path] : [])) : [];
  }

  async function ageOf(paths: string[]): Promise<number | null> {
    const times = await Promise.all(paths.map((path) => stat(join(root, path)).then((s) => s.mtimeMs, () => null)));
    const known = times.filter((t): t is number => t !== null);

    return known.length ? Date.now() - Math.max(...known) : null;
  }

  async function health(): Promise<ViewHealth[]> {
    const rows = await store.list();

    return Promise.all(rows.map(async (row) => ({ id: row.id, title: row.title, problem: row.problem, rows: null, ms: 0, ageMs: await ageOf(await filePaths(row.id)) })));
  }

  async function shown(): Promise<Set<string>> {
    const rows = await store.list();

    return new Set((await Promise.all(rows.map((row) => filePaths(row.id)))).flat());
  }

  async function candidates(): Promise<Candidate[]> {
    const found: Candidate[] = [];

    for (const dir of DATA_DIRS) {
      for (const name of (await readdir(join(root, dir)).catch(() => [] as string[])).sort()) {
        const format = FORMATS[extname(name)];
        format && found.push({ path: `${dir}/${name}`, format });
      }
    }

    return found;
  }

  return { health, shown, candidates };
}
