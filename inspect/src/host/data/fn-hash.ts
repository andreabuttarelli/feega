import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';

export type Graph = { ok: true; files: string[]; hash: string } | { ok: false; problem: string };

const LOCAL_IMPORT = /(?:\bfrom|\bimport|\brequire)\s*\(?\s*['"](\.[^'"]*)['"]/g;
const OUTSIDE_IMPORT = /(?:\bfrom|\bimport|\brequire)\s*\(?\s*['"](\/[^'"]*|file:[^'"]*)['"]/;
const EXTENSIONS = ['', '.ts', '.tsx', '.js', '.mjs', '.cjs', '.json'];
const INDEXES = EXTENSIONS.slice(1).map((ext) => `/index${ext}`);
const JS_TO_TS: Record<string, string> = { '.js': '.ts', '.mjs': '.mts', '.cjs': '.cts' };
const SHORT_HASH = 16;
const MISSING = 'missing:';

const sha = (text: string | Buffer) => createHash('sha256').update(text).digest('hex');

function candidatesOf(base: string): string[] {
  const swapped = Object.entries(JS_TO_TS)
    .filter(([from]) => base.endsWith(from))
    .map(([from, to]) => base.slice(0, -from.length) + to);

  return [...EXTENSIONS.map((ext) => base + ext), ...INDEXES.map((index) => base + index), ...swapped];
}

async function firstFile(base: string): Promise<string | null> {
  for (const candidate of candidatesOf(base)) {
    const content = await readFile(candidate).catch(() => null);
    if (content) {
      return candidate;
    }
  }

  return null;
}

export async function graphOf(root: string, file: string): Promise<Graph> {
  const realRoot = await realpath(root).catch(() => resolve(root));
  const inside = (path: string) => path === realRoot || path.startsWith(realRoot + sep);
  const seen = new Map<string, string>();
  const queue = [resolve(root, file)];

  while (queue.length) {
    const path = queue.pop()!;
    if (seen.has(path)) {
      continue;
    }
    const real = await realpath(path).catch(() => path);
    if (!inside(real)) {
      return { ok: false, problem: `${relative(root, path)} is outside the project, so Feega will not run it` };
    }
    const content = await readFile(path).catch(() => null);
    if (!content) {
      return { ok: false, problem: `${relative(root, path)} cannot be read` };
    }
    seen.set(path, sha(content));
    const text = content.toString('utf8');
    if (OUTSIDE_IMPORT.test(text)) {
      return { ok: false, problem: `${relative(root, path)} imports a file by absolute path, which Feega will not run` };
    }
    for (const [, specifier] of text.matchAll(LOCAL_IMPORT)) {
      const wanted = resolve(dirname(path), specifier);
      const found = await firstFile(wanted);
      if (found) {
        queue.push(found);
        continue;
      }
      seen.set(`${MISSING}${relative(root, wanted)}`, '');
    }
  }
  const entries = [...seen.entries()]
    .map(([path, digest]) => [path.startsWith(MISSING) ? path : relative(root, path).split(sep).join('/'), digest])
    .sort(([a], [b]) => (a < b ? -1 : 1));

  return { ok: true, files: entries.map(([path]) => path).filter((path) => !path.startsWith(MISSING)), hash: sha(JSON.stringify(entries)).slice(0, SHORT_HASH) };
}

export const approvalKey = (graphHash: string, reads: string[]) => sha(`${graphHash}\n${[...reads].sort().join(',')}`).slice(0, SHORT_HASH);
