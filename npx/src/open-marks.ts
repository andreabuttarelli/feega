import { appendFileSync } from 'node:fs';
import { SITE_SETTLED } from '../../packages/share-protocol/src/live';

const MARK_OF: readonly (readonly [prefix: string, mark: string])[] = [
  ['feega: editing', 'host'],
  ['Installing dependencies', 'install'],
  ['feega: dependencies installed', 'installed'],
  [SITE_SETTLED, 'site']
];

type Marking = { print: (line: string) => void; file: string | undefined; nowMs?: () => number; append?: (file: string, text: string) => void };

export function markingPrint({ print, file, nowMs = Date.now, append = appendFileSync }: Marking): (line: string) => void {
  const leave = (mark: string): void => {
    try {
      append(file as string, `${mark} ${nowMs()}\n`);
    } catch {
      return;
    }
  };

  return (line) => {
    const mark = file ? MARK_OF.find(([prefix]) => line.startsWith(prefix))?.[1] : undefined;
    if (mark) {
      leave(mark);
    }

    print(line);
  };
}
