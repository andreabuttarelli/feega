import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const PSEUDO = /:{1,2}[\w-]+(\([^)]*\))?/g;
const FIRST_SELECTOR = /^[^,]+/;
const BOUNDARY = /[{};>]/;

const insideTag = (prefix: string): boolean => prefix.lastIndexOf('<') > prefix.lastIndexOf('>');

function openBrace(prefix: string): number {
  let depth = 0;
  for (let at = prefix.length - 1; at >= 0; at--) {
    if (prefix[at] === '}') {
      depth++;
      continue;
    }
    if (prefix[at] !== '{') {
      continue;
    }
    if (depth === 0) {
      return at;
    }
    depth--;
  }

  return -1;
}

function lastBoundary(head: string): number {
  for (let at = head.length - 1; at >= 0; at--) {
    if (BOUNDARY.test(head[at])) {
      return at;
    }
  }

  return -1;
}

export function selectorAt(text: string, line: number, col: number): string | null {
  const lines = text.split('\n');
  const prefix = [...lines.slice(0, line - 1), (lines[line - 1] ?? '').slice(0, Math.max(col - 1, 0))].join('\n');
  if (insideTag(prefix)) {
    return null;
  }
  const open = openBrace(prefix);
  if (open < 0) {
    return null;
  }
  const head = prefix.slice(0, open);
  const start = lastBoundary(head);

  return head.slice(start + 1).trim().replace(PSEUDO, '').match(FIRST_SELECTOR)?.[0].trim() || null;
}

type Place = { file: string; line: number; col: number };

export async function withSelectors<T extends Place>(root: string, items: T[]): Promise<(T & { selector?: string })[]> {
  const texts = new Map<string, string>();
  for (const file of new Set(items.map((item) => item.file))) {
    texts.set(file, await readFile(join(root, file), 'utf8').catch(() => ''));
  }

  return items.map((item) => {
    const selector = selectorAt(texts.get(item.file) ?? '', item.line, item.col);

    return selector ? { ...item, selector } : item;
  });
}
