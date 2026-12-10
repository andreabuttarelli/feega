import { execFile } from 'node:child_process';

const POLL_PARENT_MS = 1000;
const SIGKILL = 'SIGKILL';
const WINDOWS = 'win32';

function killOwnTree() {
  if (process.platform === WINDOWS) {
    execFile('taskkill', ['/pid', String(process.pid), '/T', '/F'], () => process.exit(1));
    return;
  }

  try {
    process.kill(-process.pid, SIGKILL);
  } catch {
    process.kill(process.pid, SIGKILL);
  }
}

export function dieWithParent() {
  const parent = process.ppid;

  process.stdin.on('end', killOwnTree);
  process.stdin.on('close', killOwnTree);
  process.stdin.on('error', killOwnTree);
  process.stdin.resume();

  setInterval(() => process.ppid !== parent && killOwnTree(), POLL_PARENT_MS).unref();
}
