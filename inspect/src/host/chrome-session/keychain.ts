import { execFile } from 'node:child_process';
import type { Password } from './read';

export type Exec = (file: string, args: string[]) => Promise<string>;

export const runTool: Exec = (file, args) =>
  new Promise((resolve, reject) => {
    execFile(file, args, { encoding: 'utf8' }, (error, stdout) => (error ? reject(new Error('tool failed')) : resolve(stdout)));
  });

export const passwordFrom =
  (run: Exec): Password =>
  async (service) => {
    try {
      return (await run('security', ['find-generic-password', '-w', '-s', service])).trim();
    } catch {
      return null;
    }
  };

export const keychainPassword = passwordFrom(runTool);
