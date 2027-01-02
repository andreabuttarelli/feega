import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { identitiesFor, type Identity, type NamedChat } from '../../../../packages/faces/src';

const INDEX_FILE = 'index.json';

export function storedIdentities(chatsDir: string | undefined): Map<string, Pick<NamedChat, 'name' | 'face'>> {
  const found = new Map<string, Pick<NamedChat, 'name' | 'face'>>();
  if (chatsDir === undefined) {
    return found;
  }
  let saved: Record<string, NamedChat>;
  try {
    saved = JSON.parse(readFileSync(join(chatsDir, INDEX_FILE), 'utf8')) as Record<string, NamedChat>;
  } catch {
    return found;
  }
  for (const [id, row] of Object.entries(saved)) {
    if (row?.name || row?.face) {
      found.set(id, { ...(row.name && { name: row.name }), ...(row.face && { face: row.face }) });
    }
  }

  return found;
}

export function identifyRows<T extends NamedChat>(rows: T[]): Map<string, Identity> {
  return identitiesFor(rows);
}
