import { existsSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { filesOf } from './run-files';
import { RunPhase, writeMeta, type RunMeta } from './run-meta';
import { ORPHAN_MS, RETAIN_MS, sweepRuns } from './stale';

const NOW = 1_000_000_000_000;
const DEAD = 111;
const ALIVE = 222;

const dirOf = () => mkdtempSync(join(tmpdir(), 'st-'));

const deps = { alive: (pid: number) => pid === ALIVE, now: () => NOW };

const meta = (over: Partial<RunMeta>): RunMeta => ({ chat: 'c1', pid: DEAD, cwd: '/w', startedAt: NOW - 1000, phase: RunPhase.Working, endedAt: null, sessionId: 's', ...over });

const plant = (dir: string, over: Partial<RunMeta>) => {
  const files = filesOf(dir, over.chat ?? 'c1');
  writeMeta(files.meta, meta(over));
  [files.log, files.socket, files.spec].forEach((path) => writeFileSync(path, ''));

  return files;
};

describe('cleaning up runs on startup', () => {
  it('removes the socket, log, meta and spec of a supervisor whose pid is dead', () => {
    const dir = dirOf();
    const files = plant(dir, { phase: RunPhase.Working });

    sweepRuns(dir, deps);

    expect([files.socket, files.log, files.meta, files.spec].some((path) => existsSync(path))).toBe(false);
  });

  it('lists a dead supervisor that died mid-turn as interrupted, and one that finished as neither', () => {
    const dir = dirOf();
    plant(dir, { chat: 'cut', phase: RunPhase.Working });
    plant(dir, { chat: 'done', phase: RunPhase.Idle, endedAt: NOW - 1 });

    const survey = sweepRuns(dir, deps);

    expect(survey.interrupted.map((each) => each.chat)).toEqual(['cut']);
    expect(survey.finished.map((each) => each.chat)).toEqual(['done']);
  });

  it('does not list a run that ended long ago as interrupted', () => {
    const dir = dirOf();
    plant(dir, { phase: RunPhase.Idle, endedAt: NOW - RETAIN_MS - 1 });

    expect(sweepRuns(dir, deps).interrupted).toEqual([]);
  });

  it('leaves a live supervisor alone and lists it', () => {
    const dir = dirOf();
    const files = plant(dir, { pid: ALIVE });

    const found = sweepRuns(dir, deps);

    expect(found.live.map((each) => each.chat)).toEqual(['c1']);
    expect([files.socket, files.log, files.meta].every((path) => existsSync(path))).toBe(true);
  });

  it('keeps the log of a run that ended cleanly, drops its socket, and lists it as finished', () => {
    const dir = dirOf();
    const files = plant(dir, { phase: RunPhase.Idle, endedAt: NOW - 1000 });

    const found = sweepRuns(dir, deps);

    expect(found.finished.map((each) => each.chat)).toEqual(['c1']);
    expect(existsSync(files.log)).toBe(true);
    expect(existsSync(files.socket)).toBe(false);
  });

  it('drops a finished run nobody collected within the retention window', () => {
    const dir = dirOf();
    const files = plant(dir, { phase: RunPhase.Idle, endedAt: NOW - RETAIN_MS - 1 });

    const found = sweepRuns(dir, deps);

    expect(found.finished).toEqual([]);
    expect(existsSync(files.log)).toBe(false);
  });

  it('removes files that belong to no meta once they are old, not while fresh', () => {
    const dir = dirOf();
    const old = filesOf(dir, 'old1');
    const fresh = filesOf(dir, 'new1');
    writeFileSync(old.spec, '');
    writeFileSync(fresh.spec, '');
    const stamp = (NOW - ORPHAN_MS - 1000) / 1000;
    utimesSync(old.spec, stamp, stamp);
    utimesSync(fresh.spec, NOW / 1000, NOW / 1000);

    sweepRuns(dir, deps);

    expect(existsSync(old.spec)).toBe(false);
    expect(existsSync(fresh.spec)).toBe(true);
  });

  it('only touches the runs it names', () => {
    const dir = dirOf();
    const other = plant(dir, { chat: 'c2', pid: ALIVE });
    plant(dir, { chat: 'c1', phase: RunPhase.Working });

    sweepRuns(dir, deps);

    expect(existsSync(other.meta)).toBe(true);
  });
});
