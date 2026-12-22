import { readdir, readFile, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { BlockSourceKind } from './spec-kit';
import type { BlockSource } from './dashboard-spec';
import type { MdSource } from './markdown-files';
import type { Candidate, ViewHealth } from './data-agent';
import { dashboardStore } from './dashboard-store';
import { viewRuns } from './view-runs';

const CONTENT_DIR = 'content';
const DATA_DIRS = [CONTENT_DIR, 'data'];
const FORMATS: Record<string, Candidate['format']> = { '.json': 'json', '.csv': 'csv' };
const MARKDOWN_EXTENSIONS = ['.md', '.mdx'];
const FRONTMATTER = /^---[ \t]*\r?\n(?:[\s\S]*?\r?\n)?---/;

const SHOWN: Partial<Record<BlockSourceKind, (source: BlockSource) => string[]>> = {
  [BlockSourceKind.File]: (source) => [(source as Extract<BlockSource, { kind: BlockSourceKind.File }>).path],
  [BlockSourceKind.Markdown]: (source) => [(source as MdSource).glob]
};

export function dataFacts(root: string) {
  const store = dashboardStore(root);

  async function filePaths(id: string): Promise<string[]> {
    const read = await store.read(id);

    return read.ok ? read.dashboard.blocks.flatMap((block) => ('source' in block ? SHOWN[block.source.kind]?.(block.source) ?? [] : [])) : [];
  }

  async function ageOf(paths: string[]): Promise<number | null> {
    const times = await Promise.all(paths.map((path) => stat(join(root, path)).then((s) => s.mtimeMs, () => null)));
    const known = times.filter((t): t is number => t !== null);

    return known.length ? Date.now() - Math.max(...known) : null;
  }

  async function health(): Promise<ViewHealth[]> {
    const rows = await store.list();
    const runs = await viewRuns(root).read();

    return Promise.all(rows.map(async (row) => ({ id: row.id, title: row.title, problem: row.problem, rows: runs[row.id]?.rows ?? null, ms: runs[row.id]?.ms ?? 0, error: runs[row.id]?.error, ageMs: await ageOf(await filePaths(row.id)) })));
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

    return [...found, ...(await markdownFolders())];
  }

  async function withFrontmatter(dir: string, name: string): Promise<boolean> {
    return FRONTMATTER.test(await readFile(join(root, dir, name), 'utf8').catch(() => ''));
  }

  async function markdownIn(dir: string): Promise<Candidate[]> {
    const names = await readdir(join(root, dir)).catch(() => [] as string[]);
    const found: Candidate[] = [];

    for (const ext of MARKDOWN_EXTENSIONS) {
      const files = names.filter((name) => extname(name) === ext);
      const framed = await Promise.all(files.map((name) => withFrontmatter(dir, name)));
      framed.some(Boolean) && found.push({ path: `${dir}/*${ext}`, format: 'markdown' });
    }

    return found;
  }

  async function markdownFolders(): Promise<Candidate[]> {
    const entries = await readdir(join(root, CONTENT_DIR), { withFileTypes: true }).catch(() => []);
    const dirs = [CONTENT_DIR, ...entries.filter((e) => e.isDirectory()).map((e) => `${CONTENT_DIR}/${e.name}`).sort()];

    return (await Promise.all(dirs.map(markdownIn))).flat();
  }

  return { health, shown, candidates };
}
