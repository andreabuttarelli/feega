import { readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Notice, SendResult } from './answer';
import { differing } from './plain-text';
import { namesOf, type Named } from './names';
import { Do, Keep, bringIn, keepOne, sentenceOf, undoBringIn, type BroughtIn, type Undone } from './bring-in';
import { startCarry, Sent } from './carry';
import { Consent, type ConsentStore } from './consent';
import { gitAt, type Git } from './git';
import { githubBase } from './payload';
import type { CarryScheduler } from './scheduler';
import type { SnapshotBody, WireFile } from './wire';

export type NewerWire = { from: string; atMs: number; base: string; files: WireFile[] };

export type NewerAsk = { project: string; place: string; afterMs: number };

export type CarryApi = {
  snapshot: (body: SnapshotBody) => Promise<SendResult>;
  newer: (ask: NewerAsk) => Promise<NewerWire | null>;
};

export type HostPorts = {
  cwd: string;
  gitDir: string;
  launch: string[];
  place: string;
  project: () => string | null;
  api: CarryApi;
  consent: ConsentStore;
  enabled: () => boolean;
  told: (notice: Notice) => void;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  nowMs: () => number;
};

export type OfferView = { from: string; atMs: number; when: string; paths: string[]; summary: string; names: Named[]; others: number };

export type Side = { at: string; lines: string[] };

export type Clash = { path: string; copy: string; name: string; here: Side; there: Side };

export type Brought = { from: string; sentences: string[]; undoRef: string | null; clashes: Clash[] };

const SEEN_FILE = 'feega-carry-seen.json';
const TOLD_FILE = 'feega-carry-told.json';
const TREE_INDEX_FILE = 'feega-bring-index';
const BYTES_FILE = 'feega-bring-bytes';
const EXCERPT_BYTES = 20000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const BOARD_PATH = /^\.feega\/boards\/([^/]+)\//;
const FLOW_PATH = /^\.feega\/flows\/.+\.json$/;

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;

export function summaryOf(paths: string[]): string {
  const boards = new Set(paths.map((path) => BOARD_PATH.exec(path)?.[1]).filter(Boolean)).size;
  const flows = paths.filter((path) => FLOW_PATH.test(path)).length;
  const files = paths.filter((path) => !BOARD_PATH.test(path) && !FLOW_PATH.test(path)).length;
  const parts = [boards > 0 && plural(boards, 'board', 'boards'), flows > 0 && plural(flows, 'flow', 'flows'), files > 0 && plural(files, 'file', 'files')].filter(Boolean) as string[];

  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : (parts[0] ?? '');
}

export function whenOf(atMs: number, nowMs: number): string {
  const when = new Date(atMs);

  return nowMs - atMs < WEEK_MS ? when.toLocaleDateString('en-GB', { weekday: 'long' }) : when.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function clockOf(atMs: number, nowMs: number): string {
  const at = new Date(atMs);
  const now = new Date(nowMs);
  const time = at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (at.toDateString() === now.toDateString()) {
    return `today ${time}`;
  }

  return `${whenOf(atMs, nowMs)} ${time}`;
}

function textOf(cwd: string, path: string): string {
  try {
    return readFileSync(join(cwd, path)).subarray(0, EXCERPT_BYTES).toString('utf8');
  } catch {
    return '';
  }
}

function modifiedAt(cwd: string, path: string, fallback: number): number {
  try {
    return statSync(join(cwd, path)).mtimeMs;
  } catch {
    return fallback;
  }
}

function clashOf(cwd: string, item: { path: string; target?: string | null }, from: string, atMs: number, nowMs: number): Clash {
  const copy = item.target as string;
  const { here, there } = differing(textOf(cwd, item.path), textOf(cwd, copy));
  const name = namesOf([item.path]).named[0]?.name ?? item.path.split('/').pop() ?? item.path;

  return {
    path: item.path,
    copy,
    name,
    here: { at: clockOf(modifiedAt(cwd, item.path, nowMs), nowMs), lines: here },
    there: { at: clockOf(atMs, nowMs), lines: there }
  };
}

const readTold = (gitDir: string): string[] => {
  try {
    return JSON.parse(readFileSync(join(gitDir, TOLD_FILE), 'utf8')) as string[];
  } catch {
    return [];
  }
};

const readSeen = (gitDir: string): number => {
  try {
    return (JSON.parse(readFileSync(join(gitDir, SEEN_FILE), 'utf8')) as { atMs?: number }).atMs ?? 0;
  } catch {
    return 0;
  }
};

const writeSeen = (gitDir: string, atMs: number): void => writeFileSync(join(gitDir, SEEN_FILE), JSON.stringify({ atMs }));

async function hasCommit(git: Git, sha: string): Promise<boolean> {
  try {
    await git(['cat-file', '-e', `${sha}^{commit}`]);

    return true;
  } catch {
    return false;
  }
}

async function treeOf(git: Git, gitDir: string, { base, files }: NewerWire): Promise<string> {
  const index = join(gitDir, TREE_INDEX_FILE);
  const bytes = join(gitDir, BYTES_FILE);
  const env = { GIT_INDEX_FILE: index };
  rmSync(index, { force: true });
  await git(['read-tree', base], { env });

  for (const file of files) {
    if ('deleted' in file) {
      await git(['update-index', '--force-remove', '--', file.path], { env });
      continue;
    }

    writeFileSync(bytes, Buffer.from(file.base64, 'base64'));
    const blob = (await git(['hash-object', '-w', '--no-filters', bytes])).trim();
    await git(['update-index', '--add', '--cacheinfo', `${file.mode},${blob},${file.path}`], { env });
  }

  const tree = (await git(['write-tree'], { env })).trim();
  rmSync(index, { force: true });
  rmSync(bytes, { force: true });

  return tree;
}

export function carryHost(ports: HostPorts) {
  const git = gitAt(ports.cwd);
  let scheduler: CarryScheduler | null = null;
  let pending: { wire: NewerWire; tree: string } | null = null;
  let undoRef: string | null = null;

  const baseOf = async (): Promise<string | null> => {
    const branch = (await git(['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => '')).trim();

    return branch ? githubBase(git, branch) : null;
  };

  function tellOnce(notice: Notice | null): void {
    const told = readTold(ports.gitDir);
    if (!notice || told.includes(notice.code)) {
      return;
    }

    writeFileSync(join(ports.gitDir, TOLD_FILE), JSON.stringify([...told, notice.code]));
    ports.told(notice);
  }

  function start(): void {
    if (scheduler || !ports.enabled()) {
      return;
    }

    scheduler = startCarry({
      cwd: ports.cwd,
      gitDir: ports.gitDir,
      launch: ports.launch,
      project: ports.project,
      place: ports.place,
      consent: () => (ports.enabled() ? ports.consent.read() : Consent.Off),
      base: baseOf,
      send: async (body) => {
        const { sent, notice } = await ports.api.snapshot(body).catch((): SendResult => ({ sent: Sent.TryLater, notice: null }));
        tellOnce(notice);

        return sent;
      },
      setTimer: ports.setTimer,
      clearTimer: ports.clearTimer
    });
  }

  function stop(): void {
    scheduler?.stop();
    scheduler = null;
  }

  async function check(): Promise<OfferView | null> {
    const project = ports.project();
    if (!ports.enabled() || !project) {
      return null;
    }

    const wire = await ports.api.newer({ project, place: ports.place, afterMs: readSeen(ports.gitDir) }).catch(() => null);
    if (!wire || wire.files.length === 0 || !(await hasCommit(git, wire.base))) {
      return null;
    }

    pending = { wire, tree: await treeOf(git, ports.gitDir, wire) };
    const paths = wire.files.map((file) => file.path);

    const { named, others } = namesOf(paths);

    return { from: wire.from, atMs: wire.atMs, when: whenOf(wire.atMs, ports.nowMs()), paths, summary: summaryOf(paths), names: named, others };
  }

  async function bring(): Promise<Brought | null> {
    if (!pending) {
      return null;
    }

    const { wire, tree } = pending;
    const done: BroughtIn = await bringIn({ git, cwd: ports.cwd, base: wire.base, incoming: tree, from: wire.from, nowMs: ports.nowMs() });
    writeSeen(ports.gitDir, wire.atMs);
    pending = null;
    undoRef = done.undoRef;

    return {
      from: wire.from,
      sentences: done.items.map((item) => sentenceOf(item, wire.from)),
      undoRef: done.undoRef,
      clashes: done.items.filter((item) => item.do === Do.Side).map((item) => clashOf(ports.cwd, item, wire.from, wire.atMs, ports.nowMs()))
    };
  }

  function later(): void {
    if (pending) {
      writeSeen(ports.gitDir, pending.wire.atMs);
    }
    pending = null;
  }

  async function keep(path: string, copy: string, which: Keep): Promise<void> {
    const undoneBy = await keepOne({ git, cwd: ports.cwd, path, copy, keep: which, nowMs: ports.nowMs() });
    undoRef = undoneBy ?? undoRef;
  }

  async function undo(): Promise<Undone | null> {
    if (!undoRef) {
      return null;
    }

    const undone = await undoBringIn({ git, cwd: ports.cwd, undoRef });
    undoRef = null;

    return undone;
  }

  return { start, stop, check, bring, later, keep, undo, changed: () => scheduler?.changed(), flush: () => scheduler?.flush(), consent: ports.consent };
}
