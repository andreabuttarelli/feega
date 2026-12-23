import { APP_DIR, MACHINE_MADE_FILE } from './bootstrap';
import { isOnMachine, pathspecExcludes } from '../../../../packages/carry-on/src/project-paths';
import type { Change, FileMode } from './save-out';

export type Run = (script: string) => Promise<string>;

export type BaseEntry = { path: string; sha: string; mode: string };

export type TooBig = { path: string; bytes: number };

export type Collected = { changes: Change[]; tooBig: TooBig[] };

export const MAX_FILE_BYTES = 25_000_000;
export const CHUNK_CHARS = 340_000;

const PAGE_LINES = 2000;
const SIZE_BATCH = 500;
const SUBMODULE = '160000';
const LISTED = /^(\d+) ([0-9a-f]+) \d+\t(.*)$/;

type Listed = { path: string; sha: string; mode: string };

const listPage = (from: number, to: number): string =>
  [`cd ${APP_DIR}`, `git add -A -- . ${pathspecExcludes()} > /dev/null 2>&1 || true`, `git -c core.quotepath=off ls-files -s | sed -n '${from},${to}p'`].join('\n');

const sizesOf = (shas: string[]): string => `cd ${APP_DIR}\nprintf '%s\\n' ${shas.join(' ')} | git cat-file --batch-check='%(objectname) %(objectsize)'`;

const chunkOf = (sha: string, index: number): string => `cd ${APP_DIR}\ngit cat-file blob ${sha} | base64 -w0 | cut -c${index * CHUNK_CHARS + 1}-${(index + 1) * CHUNK_CHARS}`;

const parse = (text: string): Listed[] =>
  text
    .split('\n')
    .map((line) => line.match(LISTED))
    .filter((match): match is RegExpMatchArray => match !== null)
    .map((match) => ({ mode: match[1], sha: match[2], path: match[3] }));

async function listAll(run: Run): Promise<Listed[]> {
  const all: Listed[] = [];

  for (let from = 1; ; from += PAGE_LINES) {
    const page = parse(await run(listPage(from, from + PAGE_LINES - 1)));
    all.push(...page);
    if (page.length < PAGE_LINES) {
      return all;
    }
  }
}

async function machineMade(run: Run): Promise<Map<string, string>> {
  const lines = (await run(`cat ${MACHINE_MADE_FILE} 2>/dev/null || true`)).split('\n');

  return new Map(lines.filter((line) => line.includes(' ')).map((line) => [line.slice(line.indexOf(' ') + 1), line.slice(0, line.indexOf(' '))]));
}

async function sizeMap(run: Run, shas: string[]): Promise<Map<string, number>> {
  const sizes = new Map<string, number>();

  for (let at = 0; at < shas.length; at += SIZE_BATCH) {
    const text = await run(sizesOf(shas.slice(at, at + SIZE_BATCH)));
    for (const line of text.split('\n')) {
      const [sha, size] = line.trim().split(' ');
      if (sha && size) {
        sizes.set(sha, Number(size));
      }
    }
  }

  return sizes;
}

async function contentOf(run: Run, sha: string): Promise<string> {
  let joined = '';

  for (let index = 0; ; index++) {
    const part = (await run(chunkOf(sha, index))).trim();
    joined += part;
    if (part.length < CHUNK_CHARS) {
      return joined;
    }
  }
}

export async function collectChanges(run: Run, base: BaseEntry[]): Promise<Collected> {
  const inBox = (await listAll(run)).filter((entry) => entry.mode !== SUBMODULE);
  const known = new Map(base.map((entry) => [entry.path, entry]));
  const present = new Set(inBox.map((entry) => entry.path));
  const made = await machineMade(run);
  const changed = inBox.filter((entry) => made.get(entry.path) !== entry.sha && (known.get(entry.path)?.sha !== entry.sha || known.get(entry.path)?.mode !== entry.mode));
  const gone = base.filter((entry) => !present.has(entry.path) && !isOnMachine(entry.path));
  const sizes = await sizeMap(run, [...new Set(changed.map((entry) => entry.sha))]);
  const tooBig = changed.filter((entry) => (sizes.get(entry.sha) ?? 0) > MAX_FILE_BYTES).map((entry) => ({ path: entry.path, bytes: sizes.get(entry.sha)! }));
  if (tooBig.length > 0) {
    return { changes: [], tooBig };
  }

  const changes: Change[] = [];
  for (const entry of changed) {
    changes.push({ path: entry.path, mode: entry.mode as FileMode, base64: await contentOf(run, entry.sha) });
  }

  return { changes: [...changes, ...gone.map((entry): Change => ({ path: entry.path, deleted: true }))], tooBig: [] };
}
