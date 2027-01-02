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

export type ProcessInfo = { pid: number; parent: number; age: number; command: string };

const ORPHAN_PARENT = 1;
const SECONDS_IN = [1, 60, 3_600];
const SECONDS_IN_DAY = 86_400;

const ageOf = (elapsed: string): number => {
  const [clock, days = '0'] = elapsed.split('-').reverse();

  return clock.split(':').reverse().reduce((sum, part, at) => sum + Number(part) * SECONDS_IN[at], Number(days) * SECONDS_IN_DAY);
};

const parseProcess = (line: string): ProcessInfo[] => {
  const found = /^\s*(\d+)\s+(\d+)\s+([\d:-]+)\s+(.+)$/.exec(line);

  return found ? [{ pid: Number(found[1]), parent: Number(found[2]), age: ageOf(found[3]), command: found[4] }] : [];
};

export const processList = (platform: NodeJS.Platform = process.platform): Promise<ProcessInfo[]> => {
  if (platform === 'win32') {
    return Promise.resolve([]);
  }

  return new Promise((resolve) => {
    execFile('ps', ['-ax', '-o', 'pid=,ppid=,etime=,command='], { encoding: 'utf8' }, (error, stdout) => {
      if (error) {
        resolve([]);
        return;
      }
      resolve(stdout.split('\n').flatMap(parseProcess));
    });
  });
};

export const descendantsOf = (processes: ProcessInfo[], root: number): ProcessInfo[] => {
  const below = new Map<number, ProcessInfo[]>();
  for (const one of processes) {
    const siblings = below.get(one.parent) ?? [];
    siblings.push(one);
    below.set(one.parent, siblings);
  }
  const found: ProcessInfo[] = [];
  const walk = (pid: number) => {
    for (const child of below.get(pid) ?? []) {
      found.push(child);
      walk(child.pid);
    }
  };
  walk(root);

  return found;
};

export const orphansSince = (processes: ProcessInfo[], seconds: number): ProcessInfo[] => processes.filter((one) => one.parent === ORPHAN_PARENT && one.age <= seconds);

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
