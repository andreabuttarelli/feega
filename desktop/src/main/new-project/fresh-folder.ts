import { mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { nameOf } from '../../../../packages/home-ui/src/new-project/defaults';

const PLAIN_NAME = 'new-project';
const DANGLING = /(-+(a|an|and|for|in|my|of|on|our|the|to|with))*-*$/;
const EXISTS = 'EEXIST';
const FIRST_COPY = 2;

const candidate = (parent: string, text: string, turn: number) => {
  const name = nameOf(text).replace(/^-+/, '').replace(DANGLING, '') || PLAIN_NAME;

  return join(parent, turn < FIRST_COPY ? name : `${name}-${turn}`);
};

export function freeFolder(parent: string, text: string): string {
  let turn = 1;
  while (existsSync(candidate(parent, text, turn))) {
    turn += 1;
  }

  return candidate(parent, text, turn);
}

export async function makeFolder(parent: string, text: string): Promise<string> {
  await mkdir(parent, { recursive: true });
  for (;;) {
    const dir = freeFolder(parent, text);
    try {
      await mkdir(dir);

      return dir;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== EXISTS) {
        throw error;
      }
    }
  }
}
