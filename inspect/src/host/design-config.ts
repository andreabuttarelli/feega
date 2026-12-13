import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Exception } from '@feega/live-edit/unlinked-colours';

const CONFIG_FILE = join('.feega', 'design.json');
const JSON_INDENT = 2;

type DesignConfig = Record<string, unknown> & { driftExceptions?: Exception[] };

async function configOf(root: string): Promise<DesignConfig> {
  try {
    return JSON.parse(await readFile(join(root, CONFIG_FILE), 'utf8')) as DesignConfig;
  } catch {
    return {};
  }
}

export const driftExceptions = async (root: string): Promise<Exception[]> => (await configOf(root)).driftExceptions ?? [];

export async function addException(root: string, added: Exception): Promise<void> {
  const config = await configOf(root);
  const known = config.driftExceptions ?? [];
  if (known.some((e) => e.file === added.file && e.context === added.context && e.literal === added.literal)) {
    return;
  }
  const path = join(root, CONFIG_FILE);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify({ ...config, driftExceptions: [...known, added] }, null, JSON_INDENT)}\n`);
}
