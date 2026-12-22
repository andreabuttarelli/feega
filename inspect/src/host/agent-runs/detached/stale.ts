import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { filesOf, type RunFiles } from './run-files';
import { RunPhase, readMeta, type RunMeta } from './run-meta';

export const RETAIN_MS = 7 * 24 * 60 * 60 * 1000;
export const ORPHAN_MS = 60 * 1000;

const CHAT_FILE = /^([A-Za-z0-9_-]+)\.(json|jsonl|sock|spec\.json)$/;

export enum Standing {
  Live = 'live',
  Finished = 'finished',
  Stale = 'stale'
}

export type SweepDeps = { alive: (pid: number) => boolean; now: () => number };

export type Survey = { live: RunMeta[]; finished: RunMeta[]; interrupted: RunMeta[] };

export const pidAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);

    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
};

export const standingOf = (meta: RunMeta, files: RunFiles, deps: SweepDeps): Standing => {
  if (deps.alive(meta.pid)) {
    return Standing.Live;
  }

  const kept = meta.phase === RunPhase.Idle && meta.endedAt !== null && deps.now() - meta.endedAt < RETAIN_MS;

  return kept && existsSync(files.log) ? Standing.Finished : Standing.Stale;
};

const removeSocket = (files: RunFiles) => rmSync(files.socket, { force: true });

export const eraseRun = (files: RunFiles) => [files.socket, files.log, files.meta, files.spec].forEach((path) => rmSync(path, { force: true }));

const chatsIn = (dir: string): string[] => (existsSync(dir) ? [...new Set(readdirSync(dir).flatMap((name) => CHAT_FILE.exec(name)?.[1] ?? []))] : []);

const orphaned = (files: RunFiles, deps: SweepDeps): boolean => {
  const present = [files.log, files.spec, files.socket].filter((path) => existsSync(path));

  return present.every((path) => deps.now() - statSync(path).mtimeMs > ORPHAN_MS);
};

export const sweepRuns = (dir: string, deps: SweepDeps): Survey => {
  const survey: Survey = { live: [], finished: [], interrupted: [] };

  for (const chat of chatsIn(dir)) {
    const files = filesOf(dir, chat);
    const meta = readMeta(files.meta);
    if (!meta) {
      orphaned(files, deps) && eraseRun(files);
      continue;
    }

    const standing = standingOf(meta, files, deps);
    if (standing === Standing.Live) {
      survey.live.push(meta);
      continue;
    }

    if (standing === Standing.Finished) {
      removeSocket(files);
      rmSync(files.spec, { force: true });
      survey.finished.push(meta);
      continue;
    }

    meta.phase === RunPhase.Idle || survey.interrupted.push(meta);
    eraseRun(files);
  }

  return survey;
};

export const surveyRuns = (dir: string): Survey => sweepRuns(dir, { alive: pidAlive, now: Date.now });
