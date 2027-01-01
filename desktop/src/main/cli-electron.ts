import { app, powerSaveBlocker } from 'electron';
import { join } from 'node:path';
import { cliEnv } from './cli-env';
import { type CliShell } from './cli-process';

export const bundledDir = () => (app.isPackaged ? join(process.resourcesPath, 'npx') : join(__dirname, '..', '..', 'npx', 'dist'));

export const shippedDictation = () => (app.isPackaged && process.platform === 'darwin' ? join(process.resourcesPath, 'dictation', 'Feega Dictation.app') : undefined);

export const electronShell = (): CliShell => ({
  program: process.execPath,
  cli: [join(bundledDir(), 'cli.cjs')],
  env: (options) => cliEnv(process.env, options, app.getPath('userData'), shippedDictation()),
  blocker: powerSaveBlocker
});
