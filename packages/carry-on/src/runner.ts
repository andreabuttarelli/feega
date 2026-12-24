import { spawn } from 'node:child_process';
import { constants, setPriority } from 'node:os';
import type { WorkerAnswer, WorkerAsk } from './worker';

const NICE = ['nice', '-n', '19'];
const WINDOWS = 'win32';
const KILL = 'SIGKILL';

export class Dropped extends Error {
  constructor() {
    super('snapshot dropped');
  }
}

const lowered = (platform: NodeJS.Platform, command: string[]): string[] => (platform === WINDOWS ? command : [...NICE, ...command]);

function kill(pid: number | undefined, platform: NodeJS.Platform): void {
  if (pid === undefined) {
    return;
  }

  try {
    process.kill(platform === WINDOWS ? pid : -pid, KILL);
  } catch {
    return;
  }
}

export function runWorker(launch: string[], ask: WorkerAsk, signal: AbortSignal, platform: NodeJS.Platform = process.platform): Promise<WorkerAnswer> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new Dropped());

      return;
    }

    const [command, ...args] = lowered(platform, [...launch, JSON.stringify(ask)]);
    const child = spawn(command, args, { cwd: ask.cwd, detached: platform !== WINDOWS, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' } });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    const drop = () => kill(child.pid, platform);

    if (platform === WINDOWS && child.pid !== undefined) {
      setPriority(child.pid, constants.priority.PRIORITY_LOW);
    }

    child.stdout.on('data', (chunk: Buffer) => out.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => err.push(chunk));
    signal.addEventListener('abort', drop, { once: true });
    child.on('error', reject);
    child.on('close', (code) => {
      signal.removeEventListener('abort', drop);
      if (signal.aborted) {
        reject(new Dropped());

        return;
      }
      if (code !== 0) {
        reject(new Error(Buffer.concat(err).toString() || `snapshot worker exited with ${code}`));

        return;
      }

      resolve(JSON.parse(Buffer.concat(out).toString()) as WorkerAnswer);
    });
  });
}
