import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FEEGA_PLACES, GENERATED_DIRS, Place, findPrunes, isOnMachine, pathspecExcludes } from './project-paths';

const HOST_SOURCES = ['inspect/src', 'npx/src', 'packages'];
const SOURCE_FILE = /\.(ts|mts)$/;
const NOT_PRODUCTION = /\.test\.|\.d\.ts$|(^|\/)(test|node_modules|dist)(\/|$)/;
const NAME = '([A-Za-z0-9_.-]+)';

function sourcesUnder(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (NOT_PRODUCTION.test(path)) {
      continue;
    }
    if (statSync(path).isDirectory()) {
      sourcesUnder(path, found);
      continue;
    }
    if (SOURCE_FILE.test(entry)) {
      found.push(path);
    }
  }

  return found;
}

function namesIn(text: string): string[] {
  const direct = [new RegExp(`['"\`]\\.feega/${NAME}`, 'g'), new RegExp(`join\\([^)]*?['"]\\.feega['"]\\s*,\\s*['"]${NAME}['"]`, 'g'), new RegExp(`\\[\\s*['"]\\.feega['"]\\s*,\\s*['"]${NAME}['"]`, 'g')];
  const folders = [...text.matchAll(/(?:const|let)\s+([A-Z_]+)\s*=\s*['"]\.feega['"]/g)].map((match) => match[1]);
  const viaFolder = folders.flatMap((folder) => [new RegExp(`\\b${folder}\\b\\s*,\\s*['"\`]${NAME}['"\`]`, 'g'), new RegExp(`\\$\\{${folder}\\}/${NAME}`, 'g')]);

  return [...direct, ...viaFolder].flatMap((pattern) => [...text.matchAll(pattern)].map((match) => match[1]));
}

const namesTheHostWrites = (): Map<string, string> => {
  const where = new Map<string, string>();
  for (const file of HOST_SOURCES.flatMap((dir) => sourcesUnder(dir))) {
    namesIn(readFileSync(file, 'utf8')).forEach((name) => where.set(name, file));
  }

  return where;
};

describe('what Cloud saves of .feega', () => {
  it('knows every name the host writes there, so a new one is a decision and not an accident', () => {
    const unknown = [...namesTheHostWrites()].filter(([name]) => !(name in FEEGA_PLACES)).map(([name, file]) => `${name} (${file})`);

    expect(unknown).toEqual([]);
  });

  it('finds names to compare, so the check above cannot pass empty', () => {
    const names = [...namesTheHostWrites().keys()];

    expect(names).toEqual(expect.arrayContaining(['boards', 'flows', 'agents', 'chats', 'cache', 'swarm.json']));
  });

  it('saves a name it does not know', () => {
    expect(isOnMachine('.feega/something-new/a.json')).toBe(false);
  });

  it('saves what the work is made of', () => {
    const work = ['boards', 'flows', 'agents', 'views', 'swarm.json', 'design.json', 'nav.json', 'workspace.json', 'routines', 'governance.json', 'figma-links.json', 'ignored.json', 'variants', 'skills-proposed', 'MEMORY.md', 'welcomed'];

    expect(work.filter((name) => FEEGA_PLACES[name]?.place !== Place.Saved)).toEqual([]);
  });

  it('keeps on the machine what belongs to it', () => {
    const local = ['cache', 'preview', 'signals', 'chats', 'attachments', 'visual', 'locks.json', 'backups', 'outbox', 'proposals-undo', 'editors'];

    expect(local.filter((name) => FEEGA_PLACES[name]?.place !== Place.Machine)).toEqual([]);
  });

  it('tells a path on the machine from a saved one at any depth', () => {
    expect(isOnMachine('.feega/chats/chat-1.jsonl')).toBe(true);
    expect(isOnMachine('.feega/boards/home/board.json')).toBe(false);
    expect(isOnMachine('apps/web/node_modules/x/index.js')).toBe(true);
    expect(isOnMachine('src/chats/chat-1.ts')).toBe(false);
  });

  it('excludes the same paths from the tree, the copy and the unsaved count', () => {
    expect(pathspecExcludes()).toContain("':(exclude).feega/cache'");
    expect(pathspecExcludes()).not.toContain("':(exclude).feega'");
    expect(pathspecExcludes()).toContain("':(exclude)**/node_modules'");
    expect(findPrunes('/vercel/app')).toContain("-path '/vercel/app/.feega/cache'");
    expect(GENERATED_DIRS).not.toContain('.feega');
  });
});
