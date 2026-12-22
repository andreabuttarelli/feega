import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { childEnvOf } from '../../child-env';
import { killTree } from '../../process-tree';
import { detachedRuns, type DetachedRuns } from './client';
import { runsDirOf, type RunFiles } from './run-files';
import { pidAlive } from './stale';

export const SUPERVISOR_BUNDLE = 'run-supervisor.cjs';

const READY_MS = 20_000;
const STOP_WAIT_MS = 2000;

const spawnSupervisor = (entry: string) => (files: RunFiles) => {
  const child = spawn(process.execPath, [entry, files.dir, files.chat], { env: { ...childEnvOf(process.env), ELECTRON_RUN_AS_NODE: '1' }, detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
};

export const detachedHost = (launcher: string, dir: string = runsDirOf(), keepAwake: () => boolean = () => true): DetachedRuns =>
  detachedRuns({ dir, now: Date.now, readyMs: READY_MS, stopWaitMs: STOP_WAIT_MS, alive: pidAlive, kill: (pid) => killTree(pid, 'SIGTERM'), spawn: spawnSupervisor(join(launcher, SUPERVISOR_BUNDLE)), keepAwake });
