import { spawn } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Catalog } from '../../../packages/library/src/catalog';
import type { ScaffoldPorts } from './scaffold';

const INSTALL_ARGS = ['install', '--no-audit', '--no-fund', '--no-progress'];
const TAIL_LINES = 3;
const STOP_GRACE_MS = 3000;

const signalGroup = (pid: number, signal: NodeJS.Signals) => {
  try {
    process.kill(-pid, signal);
  } catch {
    return;
  }
};

export const nodePorts = (signal?: AbortSignal): ScaffoldPorts => ({
  occupied: async (dir) => (await readdir(dir).catch(() => [])).length > 0,
  write: async (dir, files) => {
    for (const [name, text] of Object.entries(files)) {
      await mkdir(dirname(join(dir, name)), { recursive: true });
      await writeFile(join(dir, name), text);
    }
  },
  install: (dir, onLine) =>
    new Promise((resolve, reject) => {
      const windows = process.platform === 'win32';
      const child = spawn('npm', INSTALL_ARGS, { cwd: dir, shell: windows, stdio: ['ignore', 'pipe', 'pipe'], detached: Boolean(signal) && !windows });
      let forced: NodeJS.Timeout | undefined;
      const stop = () => {
        const { pid } = child;
        if (windows || !pid) {
          child.kill();
          return;
        }
        signalGroup(pid, 'SIGTERM');
        forced = setTimeout(() => signalGroup(pid, 'SIGKILL'), STOP_GRACE_MS);
      };
      signal?.addEventListener('abort', stop, { once: true });
      signal?.aborted && stop();
      const tail: string[] = [];
      const take = (chunk: Buffer) => {
        for (const line of chunk.toString('utf8').split('\n').map((l) => l.trim()).filter(Boolean)) {
          tail.push(line);
          onLine(line);
        }
      };
      child.stdout.on('data', take);
      child.stderr.on('data', take);
      child.on('error', (error) => reject(error));
      child.on('close', (code) => {
        signal?.removeEventListener('abort', stop);
        clearTimeout(forced);
        code === 0 && !signal?.aborted ? resolve() : reject(new Error(`npm install failed: ${tail.slice(-TAIL_LINES).join(' | ')}`));
      });
    })
});

export const catalogAt = async (dir: string): Promise<Catalog> => JSON.parse(await readFile(join(dir, 'library.json'), 'utf8')) as Catalog;
