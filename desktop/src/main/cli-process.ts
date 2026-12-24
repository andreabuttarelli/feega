import { app, powerSaveBlocker } from 'electron';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { OAUTH_READY_LINE } from '../../../inspect/src/host/oauth-cookies';
import { healthOf, type Health } from '../../../inspect/src/host/health-line';
import { killTree } from '../../../inspect/src/host/process-tree';
import { awakeBlocker } from './awake-blocker';
import { cliEnv, type EnvOptions } from './cli-env';
import { WAIT_FOLDER_FLAG } from '../../../npx/src/args';
import { folderLine } from '../../../npx/src/folder-line';
import { type PidFile } from './pid-file';
import { GracefulStop, platformRow } from './platform';

const EDITOR_URL = /editor (?:up|ready) on (https?:\/\/\S+)/;
const PREVIEW_OF = /preview of (https?:\/\/\S+) on (https?:\/\/\S+)/;
const GRACE_MS = 4000;
const TAIL_LINES = 4;

export const editorUrlIn = (line: string) => EDITOR_URL.exec(line)?.[1];

export type HostExit = { code: number | null; signal: string | null };

export type CliEvents = {
  onUrl: (url: string) => void;
  onPreview: (app: string, preview: string) => void;
  onFocus: () => void;
  onLine: (line: string) => void;
  onHealth: (health: Health) => void;
  onExit: (tail: string, how: HostExit) => void;
};

const MAX_PORT = 65535;
const AUTO = 0;

const reserved = new Set<number>();

const portFree = (port: number) =>
  new Promise<number | null>((resolve) => {
    const server = createServer();
    server.once('error', () => resolve(null));
    server.listen(port, '127.0.0.1', () => {
      const { port: bound } = server.address() as { port: number };
      server.close(() => resolve(bound));
    });
  });

export async function freePort(from: number = AUTO): Promise<number> {
  for (let port = from; port <= (from === AUTO ? AUTO : MAX_PORT); port++) {
    const bound = reserved.has(port) ? null : await portFree(port);
    if (bound !== null && !reserved.has(bound)) {
      reserved.add(bound);
      return bound;
    }
  }
  return freePort(AUTO);
}

export const bundledDir = () => (app.isPackaged ? join(process.resourcesPath, 'npx') : join(__dirname, '..', '..', 'npx', 'dist'));

const shippedDictation = () => (app.isPackaged && process.platform === 'darwin' ? join(process.resourcesPath, 'dictation', 'Feega Dictation.app') : undefined);

const bundledCli = () => join(bundledDir(), 'cli.cjs');

export type CliOptions = EnvOptions;

export async function startCli(dir: string | null, pids: PidFile, options: CliOptions, events: CliEvents) {
  const port = await freePort(options.editorPort);
  const cli = bundledCli();
  const args = [cli, dir ?? WAIT_FOLDER_FLAG, '--no-open', '--port', String(port)];
  const row = platformRow(process.platform);
  const child = spawn(process.execPath, args, {
    detached: row.detached,
    windowsHide: row.windowsHide,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: cliEnv(process.env, options, app.getPath('userData'), shippedDictation())
  });

  if (child.pid) {
    pids.add({ pid: child.pid, command: [process.execPath, ...args].join(' ') });
  }

  const awake = awakeBlocker(powerSaveBlocker);
  const lines: string[] = [];
  let exited = false;
  let buffer = '';
  let urlHeard = false;

  const take = (chunk: Buffer) => {
    buffer += chunk.toString('utf8');
    const parts = buffer.split('\n');
    buffer = parts.pop() ?? '';
    for (const line of parts.map((l) => l.trim()).filter(Boolean)) {
      if (awake.heard(line)) {
        continue;
      }
      const health = healthOf(line);
      if (health) {
        events.onHealth(health);
        continue;
      }

      lines.push(line);
      events.onLine(line);
      const url = editorUrlIn(line);
      if (url && !urlHeard) {
        urlHeard = true;
        events.onUrl(url);
      }
      const preview = PREVIEW_OF.exec(line);
      if (preview) {
        events.onPreview(preview[1], preview[2]);
      }
      if (line === OAUTH_READY_LINE) {
        events.onFocus();
      }
    }
  };

  child.stdout.on('data', take);
  child.stderr.on('data', take);
  child.on('exit', (code, signal) => {
    exited = true;
    awake.end();
    reserved.delete(port);
    if (child.pid) {
      pids.remove(child.pid);
    }
    events.onExit(lines.slice(-TAIL_LINES).join('\n'), { code, signal });
  });

  const stopGracefully = () => {
    if (row.graceful === GracefulStop.Stdin) {
      child.stdin.end();
      return;
    }
    if (child.pid) {
      killTree(child.pid, 'SIGTERM');
    }
  };

  return {
    give: (root: string) => void (exited || child.stdin.write(folderLine({ dir: root, path: process.env.PATH ?? '' }))),
    stop: () =>
      new Promise<void>((resolve) => {
        if (exited) {
          resolve();
          return;
        }
        const timer = setTimeout(() => child.pid && killTree(child.pid, 'SIGKILL'), GRACE_MS);
        child.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
        stopGracefully();
      })
  };
}
