import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const SCANNED = ['app', 'src/ui'];
const RAW = /\b(padding\w*|margin\w*|gap|rowGap|columnGap|fontSize|lineHeight|borderRadius|border\w*Radius|letterSpacing)\s*:\s*-?(?!0\b)\d/;

const NOT_YET_ON_TOKENS: string[] = [];
const PICTURES_OF_OTHER_SITES = ['src/ui/NoveSite.tsx'];
const EXCEPTIONS = [...NOT_YET_ON_TOKENS, ...PICTURES_OF_OTHER_SITES];

const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      return filesUnder(path);
    }

    return path.endsWith('.tsx') ? [path] : [];
  });

const offenders = SCANNED.flatMap((dir) => filesUnder(join(ROOT, dir)))
  .filter((file) => readFileSync(file, 'utf8').split('\n').some((line) => RAW.test(line)))
  .map((file) => relative(ROOT, file))
  .sort();

describe('style tokens', () => {
  it('no screen or part sets raw spacing, type or radius numbers', () => {
    expect(offenders.filter((file) => !EXCEPTIONS.includes(file))).toEqual([]);
  });

  it('the exception lists only name files that still offend', () => {
    expect(EXCEPTIONS.filter((file) => !offenders.includes(file))).toEqual([]);
  });
});
