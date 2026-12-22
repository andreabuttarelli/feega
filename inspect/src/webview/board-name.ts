const PLACEHOLDER = 'Untitled';
const NAME_MAX = 48;

const linesOf = (text: string): string[] => text.split('\n').map((line) => line.replace(/^#+\s*/, '').trim()).filter((line) => line !== '');

export const firstLine = (text: string, fallback: string): string => linesOf(text)[0]?.slice(0, NAME_MAX) || fallback;

export function docName(content: string): string {
  const lines = linesOf(content);
  const written = lines.find((line) => line !== PLACEHOLDER);

  return (written ?? lines[0] ?? 'Doc').slice(0, NAME_MAX);
}

export function distinctName(name: string, taken: string[]): string {
  let next = name;
  for (let count = 2; taken.includes(next); count++) {
    next = `${name} ${count}`;
  }

  return next;
}
