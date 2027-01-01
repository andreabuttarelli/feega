import { NOT_FETCHED, filesGuard } from './bootstrap';
import { LEGACY_PLACE, pathsOf, type Place } from './places';
import { isOnMachine, pathspecExcludes } from '../../../../packages/carry-on/src/project-paths';
import { HeldReason, type Held } from '../../../../packages/carry-on/src/secrets';
import type { Change, FileMode } from './save-out';

export type Run = (script: string) => Promise<string>;

export type BaseEntry = { path: string; sha: string; mode: string; size?: number };

export type TooBig = { path: string; bytes: number };

export type Missing = { present: number };

export type Collected = { changes: Change[]; tooBig: TooBig[]; missing?: Missing };

export enum Few {
  Doubted = 'doubted',
  Meant = 'meant'
}

export class NotFetched extends Error {
  constructor() {
    super('the files of this machine were not fetched yet');
  }
}

export const MAX_FILE_BYTES = 25_000_000;
export const CHUNK_CHARS = 340_000;

const PAGE_LINES = 2000;
const SIZE_BATCH = 500;
const SUBMODULE = '160000';
const FEW_FILES = 10;
const LISTED = /^(\d+) ([0-9a-f]+) \d+\t(.*)$/;

type Listed = { path: string; sha: string; mode: string };

const listPage = (from: number, to: number, place: Place): string =>
  [`${filesGuard(place)} || { echo ${NOT_FETCHED}; exit 0; }`, `cd ${pathsOf(place).app}`, `git add -A -- . ${pathspecExcludes()} > /dev/null 2>&1 || true`, `git -c core.quotepath=off ls-files -s | sed -n '${from},${to}p'`].join('\n');

const sizesOf = (shas: string[], place: Place): string => `cd ${pathsOf(place).app}\nprintf '%s\\n' ${shas.join(' ')} | git cat-file --batch-check='%(objectname) %(objectsize)'`;

const chunkOf = (sha: string, index: number, place: Place): string => `cd ${pathsOf(place).app}\ngit cat-file blob ${sha} | base64 -w0 | cut -c${index * CHUNK_CHARS + 1}-${(index + 1) * CHUNK_CHARS}`;

const parse = (text: string): Listed[] =>
  text
    .split('\n')
    .map((line) => line.match(LISTED))
    .filter((match): match is RegExpMatchArray => match !== null)
    .map((match) => ({ mode: match[1], sha: match[2], path: match[3] }));

async function listAll(run: Run, place: Place): Promise<Listed[]> {
  const all: Listed[] = [];

  for (let from = 1; ; from += PAGE_LINES) {
    const text = await run(listPage(from, from + PAGE_LINES - 1, place));
    if (text.trim() === NOT_FETCHED) {
      throw new NotFetched();
    }

    const page = parse(text);
    all.push(...page);
    if (page.length < PAGE_LINES) {
      return all;
    }
  }
}

async function machineMade(run: Run, place: Place): Promise<Map<string, string>> {
  const lines = (await run(`cat ${pathsOf(place).machineMade} 2>/dev/null || true`)).split('\n');

  return new Map(lines.filter((line) => line.includes(' ')).map((line) => [line.slice(line.indexOf(' ') + 1), line.slice(0, line.indexOf(' '))]));
}

async function sizeMap(run: Run, shas: string[], place: Place): Promise<Map<string, number>> {
  const sizes = new Map<string, number>();

  for (let at = 0; at < shas.length; at += SIZE_BATCH) {
    const text = await run(sizesOf(shas.slice(at, at + SIZE_BATCH), place));
    for (const line of text.split('\n')) {
      const [sha, size] = line.trim().split(' ');
      if (sha && size) {
        sizes.set(sha, Number(size));
      }
    }
  }

  return sizes;
}

async function contentOf(run: Run, sha: string, place: Place): Promise<string> {
  let joined = '';

  for (let index = 0; ; index++) {
    const part = (await run(chunkOf(sha, index, place))).trim();
    joined += part;
    if (part.length < CHUNK_CHARS) {
      return joined;
    }
  }
}

export const heldBySize = (tooBig: TooBig[]): Held[] => tooBig.map(({ path }) => ({ path, reason: HeldReason.TooBig }));

function missingOf(present: number, base: BaseEntry[], few: Few): Missing | null {
  const expected = base.filter((entry) => !isOnMachine(entry.path)).length;
  const gone = expected > 0 && (present === 0 || (few === Few.Doubted && expected >= FEW_FILES && present * 2 < expected));

  return gone ? { present } : null;
}

export async function collectChanges(run: Run, base: BaseEntry[], few = Few.Doubted, place: Place = LEGACY_PLACE): Promise<Collected> {
  const inBox = (await listAll(run, place)).filter((entry) => entry.mode !== SUBMODULE);
  const missing = missingOf(inBox.length, base, few);
  if (missing) {
    return { changes: [], tooBig: [], missing };
  }

  const known = new Map(base.map((entry) => [entry.path, entry]));
  const present = new Set(inBox.map((entry) => entry.path));
  const made = await machineMade(run, place);
  const changed = inBox.filter((entry) => made.get(entry.path) !== entry.sha && (known.get(entry.path)?.sha !== entry.sha || known.get(entry.path)?.mode !== entry.mode));
  const gone = base.filter((entry) => !present.has(entry.path) && !isOnMachine(entry.path));
  const sizes = await sizeMap(run, [...new Set(changed.map((entry) => entry.sha))], place);
  const tooBig = changed.filter((entry) => (sizes.get(entry.sha) ?? 0) > MAX_FILE_BYTES).map((entry) => ({ path: entry.path, bytes: sizes.get(entry.sha)! }));
  const heavy = new Set(tooBig.map((file) => file.path));

  const changes: Change[] = [];
  for (const entry of changed.filter((one) => !heavy.has(one.path))) {
    changes.push({ path: entry.path, mode: entry.mode as FileMode, base64: await contentOf(run, entry.sha, place) });
  }

  return { changes: [...changes, ...gone.map((entry): Change => ({ path: entry.path, deleted: true }))], tooBig };
}
