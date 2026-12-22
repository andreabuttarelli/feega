import { basename } from 'node:path';

const NOT_NAMES = new Set(['', '.', '..']);

export const isPlainName = (name: string): boolean => !NOT_NAMES.has(name) && basename(name) === name && !name.includes('\\');

export function plainName(name: string): string {
  if (!isPlainName(name)) {
    throw new Error(`"${name}" is not a plain name.`);
  }

  return name;
}
