import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SHARED_FILE, agentFile, memoryBlock } from '../../memory/memory-text';

const SLUG = /^[a-z0-9][a-z0-9-]*$/;

const textAt = (root: string, file: string): Promise<string> => readFile(join(root, file), 'utf8').catch(() => '');

export async function memoryFor(root: string, slug: string | null): Promise<string | null> {
  const mine = slug !== null && SLUG.test(slug) ? slug : null;
  const [shared, agent] = await Promise.all([textAt(root, SHARED_FILE), mine ? textAt(root, agentFile(mine)) : '']);

  return memoryBlock({ shared, agent, slug: mine });
}
