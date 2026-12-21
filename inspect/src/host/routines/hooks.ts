import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { writeAtomic } from '../settings-safe/atomic-write';
import { ROUTINES_DIR, ignoreLocal } from './store';

const HOOKS_FILE = '.hooks.json';

export type Hook = { url: string; secret: string };

export type Hooks = Record<string, Hook>;

const fileOf = (root: string): string => join(root, ROUTINES_DIR, HOOKS_FILE);

export async function loadHooks(root: string): Promise<Hooks> {
  try {
    return JSON.parse(await readFile(fileOf(root), 'utf8')) as Hooks;
  } catch {
    return {};
  }
}

export async function saveHook(root: string, routine: string, hook: Hook): Promise<void> {
  await ignoreLocal(root);
  await writeAtomic(fileOf(root), `${JSON.stringify({ ...(await loadHooks(root)), [routine]: hook }, null, 2)}\n`);
}
