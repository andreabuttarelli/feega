export enum Kind {
  Page = 'page',
  Board = 'board'
}

export type Named = { kind: Kind; name: string; label: string; path: string };

export type Names = { named: Named[]; others: number };

const HOME = 'home';
const BOARD = /^\.feega\/boards\/([^/]+)\/board\.json$/;
const GROUP = /^\(.*\)$/;
const INDEX = 'index';

type PageRule = { pattern: RegExp; indexed: boolean };

const PAGE_RULES: PageRule[] = [
  { pattern: /^(?:.*\/)?src\/routes\/(.*?)\/?\+page\.[a-z]+$/, indexed: false },
  { pattern: /^(?:.*\/)?app\/(.*?)\/?page\.[jt]sx?$/, indexed: false },
  { pattern: /^(?:.*\/)?(?:src\/)?pages\/(.+)\.(?:astro|vue|mdx?|[jt]sx?)$/, indexed: true }
];

function routeName(raw: string, indexed: boolean): string {
  const segments = raw.split('/').filter((segment) => segment !== '' && !GROUP.test(segment));
  if (indexed && segments[segments.length - 1] === INDEX) {
    segments.pop();
  }

  return segments.length === 0 ? HOME : segments.join('/');
}

function pageOf(path: string): Named | null {
  for (const { pattern, indexed } of PAGE_RULES) {
    const found = pattern.exec(path);
    if (found) {
      const name = routeName(found[1], indexed);

      return { kind: Kind.Page, name, label: name, path };
    }
  }

  return null;
}

function boardOf(path: string): Named | null {
  const found = BOARD.exec(path);

  return found ? { kind: Kind.Board, name: found[1], label: `${found[1]}, board`, path } : null;
}

export function namesOf(paths: string[]): Names {
  const named: Named[] = [];
  const seen = new Set<string>();
  let others = 0;

  for (const path of paths) {
    const one = boardOf(path) ?? pageOf(path);
    if (!one) {
      others += 1;
      continue;
    }
    if (!seen.has(one.label)) {
      seen.add(one.label);
      named.push(one);
    }
  }

  return { named, others };
}
