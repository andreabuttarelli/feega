import { spawn, type ChildProcess } from 'node:child_process';

const READY = /editor ready on (http:\/\/\S+)/;
const PREVIEW = /preview of \S+ on (http:\/\/\S+)/;
const START_TIMEOUT_MS = 120_000;
const STOP_ON_STDIN_END = 'FEEGA_STOP_ON_STDIN_END';

export type Running = { url: string; appUrl?: string };

export type Editors = {
  ensure: (dir: string) => Promise<Running>;
  release: (dir: string) => Promise<void>;
};

export const editorUrlOf = (line: string): string | null => line.match(READY)?.[1] ?? null;

const appUrlOf = (seen: string): string | undefined => seen.match(PREVIEW)?.[1];

export type Spawn = (command: string, args: string[], env: NodeJS.ProcessEnv) => ChildProcess;

const spawnPiped: Spawn = (command, args, env) => spawn(command, args, { stdio: ['pipe', 'pipe', 'inherit'], env });

export function childEditors(cli: string, spawnChild: Spawn = spawnPiped, timeoutMs = START_TIMEOUT_MS): Editors {
  const running = new Map<string, Promise<Running & { child: ChildProcess }>>();

  const launch = (dir: string) =>
    new Promise<Running & { child: ChildProcess }>((resolve, reject) => {
      const child = spawnChild(process.execPath, [cli, dir, '--no-open'], { ...process.env, [STOP_ON_STDIN_END]: '1' });
      let seen = '';

      const onData = (chunk: Buffer) => {
        seen += String(chunk);
        const url = editorUrlOf(seen);
        if (!url) {
          return;
        }

        clearTimeout(timer);
        const appUrl = appUrlOf(seen);
        seen = '';
        child.stdout?.off('data', onData);
        child.stdout?.resume?.();
        resolve(appUrl ? { url, appUrl, child } : { url, child });
      };

      const timer = setTimeout(() => {
        child.stdout?.off('data', onData);
        seen = '';
        reject(new Error(`the editor for ${dir} did not start`));
      }, timeoutMs);

      child.stdout?.on('data', onData);
      child.once('exit', () => {
        clearTimeout(timer);
        child.stdout?.off('data', onData);
        running.delete(dir);
        reject(new Error(`the editor for ${dir} stopped: ${seen.trim().split('\n').pop() ?? ''}`));
      });
    });

  return {
    ensure: async (dir) => {
      const held = running.get(dir) ?? launch(dir);
      running.set(dir, held);
      const { child: _child, ...shown } = await held.catch((error: Error) => {
        running.delete(dir);
        throw error;
      });
      return shown;
    },
    release: async (dir) => {
      const held = running.get(dir);
      running.delete(dir);
      (await held?.catch(() => undefined))?.child.kill();
    }
  };
}
