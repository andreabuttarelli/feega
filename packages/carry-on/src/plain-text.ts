export type Differing = { here: string[]; there: string[] };

const BLOCKS = /<(script|style)\b[\s\S]*?<\/\1>/gi;
const COMMENTS = /<!--[\s\S]*?-->/g;
const TAGS = /<[^>]*>/g;
const EXPRESSIONS = /\{[^{}]*\}/g;
const SHOWN_MAX = 4;
const SHOWN_CHARS = 80;

function isBinary(source: string): boolean {
  return source.includes('\0');
}

export function plainTexts(source: string): string[] {
  if (isBinary(source)) {
    return [];
  }

  const bare = source.replace(BLOCKS, '\n').replace(COMMENTS, '\n').replace(TAGS, '\n').replace(EXPRESSIONS, ' ');

  return bare
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => /[\p{L}\p{N}]/u.test(line));
}

const clipped = (line: string): string => (line.length > SHOWN_CHARS ? `${line.slice(0, SHOWN_CHARS)}...` : line);

const onlyIn = (a: string[], b: string[]): string[] => {
  const other = new Set(b);

  return a.filter((line) => !other.has(line)).slice(0, SHOWN_MAX).map(clipped);
};

export function differing(here: string, there: string): Differing {
  const mine = plainTexts(here);
  const theirs = plainTexts(there);

  return { here: onlyIn(mine, theirs), there: onlyIn(theirs, mine) };
}
