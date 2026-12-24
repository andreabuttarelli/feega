import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { join } from 'node:path';
import { DESIGN_FILE } from './design-rule';

const START = '<!-- feega:roles -->';
const END = '<!-- /feega:roles -->';
const SECTION = new RegExp(`${START}[\\s\\S]*?${END}\\n?`);

export const withRolesBlock = (current: string, block: string): string => {
  const section = block ? `${START}\n${block}\n${END}\n` : '';
  if (SECTION.test(current)) {
    return current.replace(SECTION, section);
  }
  if (!section) {
    return current;
  }
  const gap = current === '' || current.endsWith('\n\n') ? '' : current.endsWith('\n') ? '\n' : '\n\n';

  return `${current}${gap}${section}`;
};

export async function writeRolesBlock(root: string, block: string): Promise<void> {
  const file = join(root, DESIGN_FILE);
  const current = await readFile(file, 'utf8').catch(() => '');
  const next = withRolesBlock(current, block);
  if (next !== current) {
    await writeFile(file, next);
  }
}

export const ROLES_CACHE_FILE = 'roles.md';

export async function writeRolesCache(file: string, block: string): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, block);
}

export const readRolesCache = (file: string): Promise<string | null> => readFile(file, 'utf8').catch(() => null);
