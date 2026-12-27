import { execFileSync } from 'node:child_process';
import { basename, dirname, join } from 'node:path';
import { commandOf, killGroup, sameCommand, startedIn } from '../../../desktop/src/main/pid-file';

const OWN_DIR = 'app.feega.desktop';
const ELECTRON_DIR = 'Feega';
const INIT_PID = 1;

const orphaned = (pid: number): boolean => {
  try {
    return Number(execFileSync('ps', ['-o', 'ppid=', '-p', String(pid)], { encoding: 'utf8' })) === INIT_PID;
  } catch {
    return false;
  }
};

export function endElectronLeftovers(data: string): number[] {
  if (basename(data) !== OWN_DIR) {
    return [];
  }

  const left = startedIn(join(dirname(data), ELECTRON_DIR))
    .filter(({ pid, command }) => sameCommand(commandOf(pid), command) && orphaned(pid))
    .map(({ pid }) => pid);
  left.forEach(killGroup);

  return left;
}
