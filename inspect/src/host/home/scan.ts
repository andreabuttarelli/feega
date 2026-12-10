import { readFile, readdir, realpath, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { hasDevScript } from '../app-root';
import { frameworkLabelOf } from '../framework-label';
import type { ScanRules } from './scan-table';

export type ScanFs = {
  dirs: (dir: string) => Promise<string[]>;
  manifest: (dir: string) => Promise<string | null>;
  modified: (dir: string) => Promise<number>;
  real: (dir: string) => Promise<string>;
};

export type Found = { dir: string; framework: string; at: number };

const MANIFEST = 'package.json';

export const nodeScanFs: ScanFs = {
  dirs: (dir) => readdir(dir, { withFileTypes: true }).then((all) => all.filter((e) => e.isDirectory()).map((e) => e.name), () => []),
  manifest: (dir) => readFile(join(dir, MANIFEST), 'utf8').catch(() => null),
  modified: (dir) => stat(dir).then((s) => s.mtimeMs, () => 0),
  real: (dir) => realpath(dir).catch(() => dir)
};

type Pending = { dir: string; depth: number };

const wanted = (name: string, rules: ScanRules) => !name.startsWith(rules.hiddenPrefix) && !rules.skipped.includes(name);

export async function scanProjects(home: string, fs: ScanFs, now: () => number, rules: ScanRules): Promise<Found[]> {
  const started = now();
  const seen = new Set<string>();
  const found: Found[] = [];
  const queue: Pending[] = rules.folders.map((folder) => ({ dir: join(home, folder), depth: 0 }));

  while (queue.length > 0 && found.length < rules.maxResults && now() - started < rules.budgetMs) {
    const { dir, depth } = queue.shift()!;
    const identity = await fs.real(dir);
    if (seen.has(identity)) {
      continue;
    }
    seen.add(identity);

    const manifest = await fs.manifest(dir);
    if (manifest !== null && hasDevScript(manifest)) {
      found.push({ dir, framework: frameworkLabelOf(manifest), at: await fs.modified(dir) });
      continue;
    }
    if (depth === rules.depth) {
      continue;
    }

    const names = (await fs.dirs(dir)).filter((name) => wanted(name, rules)).sort();
    queue.push(...names.map((name) => ({ dir: join(dir, name), depth: depth + 1 })));
  }

  return found.sort((a, b) => b.at - a.at);
}
