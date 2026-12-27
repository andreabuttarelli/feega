import { execFile, spawn, type ChildProcess } from 'node:child_process';

export type RunCommand = (command: string, args: string[]) => unknown;

export type TreeHost = { platform: NodeJS.Platform; run: RunCommand; signal: (pid: number, signal: NodeJS.Signals) => void };

const SYSTEM: TreeHost = {
  platform: process.platform,
  run: (command, args) => execFile(command, args, () => undefined),
  signal: (pid, signal) => process.kill(pid, signal)
};

export const killTree = (pid: number, signal: NodeJS.Signals, host: TreeHost = SYSTEM) => {
  if (host.platform === 'win32') {
    host.run('taskkill', ['/pid', String(pid), '/T', '/F']);
    return;
  }
  try {
    host.signal(-pid, signal);
  } catch {
    return;
  }
};

export const processAlive = (pid: number): boolean => {
  if (!pid) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
};

export const commandLineOf = (pid: number, platform: NodeJS.Platform = process.platform): [string, string[]] =>
  platform === 'win32'
    ? ['powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`]]
    : ['ps', ['-o', 'command=', '-p', String(pid)]];

const KILL_GROUP_ON_EOF = 'read -r _; kill -9 -"$0"';

export function endWithEngine(child: ChildProcess): ChildProcess | null {
  if (!child.pid || process.platform === 'win32') {
    return null;
  }

  const guard = spawn('/bin/sh', ['-c', KILL_GROUP_ON_EOF, String(child.pid)], { detached: true, stdio: ['pipe', 'ignore', 'ignore'], env: {} });
  guard.on('error', () => undefined);
  guard.unref();
  child.once('exit', () => guard.kill('SIGKILL'));

  return guard;
}
