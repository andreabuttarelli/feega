import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MAX_ICON_BYTES = 60_000;

const CANDIDATES: Array<{ file: string; mime: string }> = [
  { file: 'public/favicon.svg', mime: 'image/svg+xml' },
  { file: 'public/favicon.png', mime: 'image/png' },
  { file: 'public/favicon.ico', mime: 'image/x-icon' },
  { file: 'static/favicon.svg', mime: 'image/svg+xml' },
  { file: 'static/favicon.png', mime: 'image/png' },
  { file: 'static/favicon.ico', mime: 'image/x-icon' },
  { file: 'src/app/icon.svg', mime: 'image/svg+xml' },
  { file: 'src/app/icon.png', mime: 'image/png' },
  { file: 'app/icon.svg', mime: 'image/svg+xml' },
  { file: 'app/icon.png', mime: 'image/png' },
  { file: 'src/app/favicon.ico', mime: 'image/x-icon' },
  { file: 'app/favicon.ico', mime: 'image/x-icon' },
  { file: 'favicon.svg', mime: 'image/svg+xml' },
  { file: 'favicon.ico', mime: 'image/x-icon' }
];

const found = new Map<string, string | null>();

const read = (dir: string): string | null => {
  for (const { file, mime } of CANDIDATES) {
    const path = join(dir, file);
    if (!existsSync(path) || statSync(path).size > MAX_ICON_BYTES) {
      continue;
    }

    return `data:${mime};base64,${readFileSync(path).toString('base64')}`;
  }

  return null;
};

export const projectIcon = (dir: string): string | null => {
  if (!found.has(dir)) {
    found.set(dir, read(dir));
  }

  return found.get(dir) ?? null;
};
