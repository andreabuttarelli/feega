import { execFile } from 'node:child_process';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, sep } from 'node:path';
import { promisify } from 'node:util';
import { BOARDS_DIR } from '@feega/boards/model';
import { SKIPPED_DIRS } from '../project-scan';
import type { ChangedFile } from '@feega/live-edit/turn-findings';
import type { UndoFile } from '../proposals/undo-store';

const run = promisify(execFile);

const MAX_FILE_BYTES = 1_000_000;
const MAX_TOTAL_BYTES = 64_000_000;
const MAX_GIT_OUTPUT = 64_000_000;
const BINARY_MARK = '\0';
const FEEGA_DIR = '.feega';
const BASELINE_BATCH = 32;
const BOARD_CODE = /\.(svelte|vue|astro|html|jsx|tsx|css)$/;

export type TurnChange = { path: string; before: string; after: string };

export type TurnWatch = {
  begin: () => Promise<void>;
  wrote: (path: string, content: string) => void;
  settle: () => Promise<TurnChange[]>;
  changed: () => ChangedFile[];
  touched: () => Promise<boolean>;
  takeBack: () => UndoFile[] | null;
  imported: () => boolean;
};

export type HostWrite = { path: string; before: string | null; after: string };

type Running = { alone: boolean; host: Map<string, HostWrite>; wrote: Map<string, string>; imports: Map<string, string> };

const running = new Map<string, Set<Running>>();

export const spoilTurns = (root: string): void => running.get(root)?.forEach((turn) => (turn.alone = false));

const noted = (turn: Running, { path, before, after }: HostWrite): void => {
  turn.host.set(path, turn.host.get(path) ?? { path, before, after });
  turn.wrote.set(path, after);
  turn.imports.set(path, after);
};

export const turnsImported = (root: string, writes: HostWrite[]): void => running.get(root)?.forEach((turn) => writes.forEach((write) => noted(turn, write)));

export const turnsRewrote = (root: string, writes: HostWrite[]): void => running.get(root)?.forEach((turn) => writes.filter((write) => turn.host.has(write.path)).forEach((write) => noted(turn, write)));

type Seen = { text: string; mtimeMs: number; size: number };

const skipped = (name: string): boolean => SKIPPED_DIRS.has(name) || name === FEEGA_DIR;

const visible = (path: string): boolean => !path.split('/').some(skipped);

async function walked(root: string, dir = ''): Promise<string[]> {
  const entries = await readdir(join(root, dir), { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(
    entries.map(async (entry) => {
      const path = dir ? `${dir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        return skipped(entry.name) ? [] : walked(root, path);
      }
      return entry.isFile() ? [path] : [];
    })
  );
  return nested.flat();
}

const boardSources = async (root: string): Promise<string[]> => (await walked(root, BOARDS_DIR)).filter((path) => BOARD_CODE.test(path));

async function listed(root: string): Promise<string[]> {
  return [...(await projectFiles(root)), ...(await boardSources(root))];
}

async function projectFiles(root: string): Promise<string[]> {
  const git = await run('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, maxBuffer: MAX_GIT_OUTPUT }).catch(() => null);
  return git ? git.stdout.split('\0').filter(Boolean).filter(visible) : walked(root);
}

async function read(root: string, path: string, room: number): Promise<Seen | null> {
  const info = await stat(join(root, path)).catch(() => null);
  if (!info?.isFile() || info.size > Math.min(MAX_FILE_BYTES, room)) {
    return null;
  }
  const text = await readFile(join(root, path), 'utf8').catch(() => null);
  if (text === null || text.includes(BINARY_MARK) || Buffer.byteLength(text) !== info.size) {
    return null;
  }
  return { text, mtimeMs: info.mtimeMs, size: info.size };
}

export function turnWatch(root: string): TurnWatch {
  let baseline = new Map<string, Seen>();
  const wrote = new Map<string, string>();
  const unkept = new Map<string, string>();
  const turn: Running = { alone: true, host: new Map(), wrote, imports: new Map() };
  let kept: UndoFile[] | null = null;
  let moved: ChangedFile[] = [];
  let baselined = false;

  const stampOf = async (path: string): Promise<string> => {
    const info = await stat(join(root, path)).catch(() => null);
    return info ? `${info.mtimeMs}:${info.size}` : '';
  };

  const entered = () => {
    const others = running.get(root) ?? new Set<Running>();
    turn.alone = others.size === 0;
    others.forEach((other) => (other.alone = false));
    running.set(root, others.add(turn));
  };

  const begin = async () => {
    baselined = false;
    baseline = new Map();
    wrote.clear();
    turn.host.clear();
    turn.imports.clear();
    unkept.clear();
    kept = null;
    moved = [];
    entered();
    let total = 0;
    const paths = await listed(root);
    for (let at = 0; at < paths.length; at += BASELINE_BATCH) {
      const batch = paths.slice(at, at + BASELINE_BATCH);
      const found = await Promise.all(batch.map((path) => read(root, path, MAX_TOTAL_BYTES - total)));
      const over: string[] = [];
      found.forEach((seen, i) => {
        if (!seen || total + seen.size > MAX_TOTAL_BYTES) {
          over.push(batch[i]!);
          return;
        }
        baseline.set(batch[i]!, seen);
        total += seen.size;
      });
      await Promise.all(over.map(async (path) => unkept.set(path, await stampOf(path))));
    }
    baselined = true;
  };

  const netOf = async (path: string): Promise<UndoFile | 'lost' | null> => {
    const unread = unkept.get(path);
    if (unread !== undefined) {
      return (await stampOf(path)) === unread ? null : 'lost';
    }
    const was = baseline.get(path);
    const info = await stat(join(root, path)).catch(() => null);
    if (was && info?.mtimeMs === was.mtimeMs && info.size === was.size) {
      return null;
    }
    const now = info ? await read(root, path, MAX_FILE_BYTES) : null;
    if (info && !now) {
      return 'lost';
    }
    const before = was ? was.text : (turn.host.get(path)?.before ?? null);
    const after = now?.text ?? '';

    return (before ?? '') === after && (before === null) === (info === null) ? null : { path, before, after };
  };

  const sinceImport = (file: UndoFile): ChangedFile[] => {
    const imported = turn.imports.get(file.path);
    if (imported === undefined) {
      return [file];
    }

    return imported === file.after ? [] : [{ ...file, before: imported }];
  };

  const changeOf = async (path: string): Promise<TurnChange | null> => {
    const was = baseline.get(path);
    const info = await stat(join(root, path)).catch(() => null);
    if (was && info?.mtimeMs === was.mtimeMs && info.size === was.size) {
      return null;
    }
    const now = info ? await read(root, path, MAX_FILE_BYTES) : null;
    if (info && !now) {
      return null;
    }
    const after = now?.text ?? '';
    const before = wrote.get(path) ?? was?.text ?? '';
    return before === after ? null : { path, before, after };
  };

  const settle = async () => {
    const paths = new Set([...baseline.keys(), ...unkept.keys(), ...(await listed(root)), ...turn.host.keys()]);
    const sorted = [...paths].sort();
    const found = await Promise.all(sorted.map(changeOf));
    const net = await Promise.all(sorted.map(netOf));
    const files = net.filter((file): file is UndoFile => file !== null && file !== 'lost');
    const unseen = [...wrote.keys()].some((path) => !paths.has(path));
    kept = turn.alone && !unseen && !net.includes('lost') ? files : null;
    running.get(root)?.delete(turn);
    moved = files.filter((file) => turn.alone || wrote.has(file.path)).flatMap(sinceImport);

    return found.filter((change): change is TurnChange => change !== null);
  };

  const changed = (): ChangedFile[] => moved;

  const hostOnly = (path: string, content: string): boolean => turn.host.has(path) && turn.imports.get(path) === content;

  const touched = async (): Promise<boolean> => {
    if ([...wrote].some(([path, content]) => !hostOnly(path, content))) {
      return true;
    }
    if (!baselined) {
      return false;
    }
    const paths = new Set([...baseline.keys(), ...unkept.keys(), ...(await listed(root)), ...turn.host.keys()]);
    const found = await Promise.all([...paths].sort().map(changeOf));

    return found.some((change) => change !== null && !hostOnly(change.path, change.after));
  };

  return { begin, wrote: (path, content) => void wrote.set(path.split(sep).join('/'), content), settle, takeBack: () => kept, changed, touched, imported: () => turn.host.size > 0 };
}
