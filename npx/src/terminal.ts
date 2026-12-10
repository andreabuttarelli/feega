import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { INSTALL_COMMAND } from './global-command';
import type { Command, Exit } from './relaunch';

const OPENERS: Partial<Record<NodeJS.Platform, (url: string) => [string, string[]]>> = {
  darwin: (url) => ['open', [url]],
  win32: (url) => ['cmd', ['/c', 'start', '', url]]
};

const FALLBACK_OPENER = (url: string): [string, string[]] => ['xdg-open', [url]];

export const interactive = (): boolean => Boolean(process.stdin.isTTY) && Boolean(process.stdout.isTTY) && !process.env.CI;

export async function askLine(question: string): Promise<string> {
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await prompt.question(question);
  prompt.close();

  return answer;
}

export function openUrl(url: string): void {
  const [command, args] = (OPENERS[process.platform] ?? FALLBACK_OPENER)(url);
  spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => undefined).unref();
}

export function installGlobal(): Promise<boolean> {
  const [command, ...args] = INSTALL_COMMAND.split(' ');

  return new Promise((resolve) => {
    spawn(command, args, { stdio: 'inherit', shell: process.platform === 'win32' }).on('error', () => resolve(false)).on('close', (code) => resolve(code === 0));
  });
}

export function runChild({ command, args, shell }: Command, env: NodeJS.ProcessEnv): Promise<Exit> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: 'inherit', env, shell });
    const keepWaiting = () => undefined;
    const forwardTerm = () => child.kill('SIGTERM');
    process.on('SIGINT', keepWaiting);
    process.on('SIGTERM', forwardTerm);
    child.on('error', () => resolve('unstartable'));
    child.on('close', (code, signal) => {
      process.off('SIGINT', keepWaiting);
      process.off('SIGTERM', forwardTerm);
      resolve({ code, signal });
    });
  });
}
