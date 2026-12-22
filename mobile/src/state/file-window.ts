const LINES_ABOVE = 8;
const LINES_SHOWN = 160;
const FIRST_LINE = 1;

export type Numbered = { n: number; text: string };

export type FileWindow = { lines: Numbered[]; above: number; below: number };

export function windowOf(text: string, line: number): FileWindow {
  const all = text.replace(/\r\n/g, '\n').split('\n');
  all.at(-1) === '' && all.pop();

  const wanted = line > all.length ? FIRST_LINE : Math.max(FIRST_LINE, line - LINES_ABOVE);
  const lines = all.slice(wanted - 1, wanted - 1 + LINES_SHOWN).map((one, at) => ({ n: wanted + at, text: one }));

  return { lines, above: wanted - 1, below: all.length - (wanted - 1 + lines.length) };
}
