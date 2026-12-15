import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Hold } from '../../messages';

export const LOCKS_FILE = '.feega/locks.json';

export function heldOf(root: string): string[] {
  const file = join(root, LOCKS_FILE);
  if (!existsSync(file)) {
    return [];
  }
  try {
    const held = (JSON.parse(readFileSync(file, 'utf8')) as { held?: unknown }).held;

    return Array.isArray(held) ? held.filter((one): one is string => typeof one === 'string') : [];
  } catch {
    return [];
  }
}

export function holdField(root: string, at: string, hold: Hold): string[] {
  const others = heldOf(root).filter((one) => one !== at);
  const held = hold === Hold.Held ? [...others, at] : others;
  const file = join(root, LOCKS_FILE);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify({ held }, null, 2)}\n`);

  return held;
}
