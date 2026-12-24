import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const SOURCE = /\.(ts|tsx)$/;
const TESTS = /\.test\.(ts|tsx)$/;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === 'node_modules' || name === 'ios') {
      return [];
    }

    return statSync(path).isDirectory() ? sources(path) : [path];
  });
}

const files = [...sources(join(ROOT, 'src')), ...sources(join(ROOT, 'app'))].filter((path) => SOURCE.test(path) && !TESTS.test(path));
const using = (needle: string) => files.filter((path) => readFileSync(path, 'utf8').includes(needle)).map((path) => path.replace(`${ROOT}/`, ''));

describe('a Cloud machine starts only from a tap', () => {
  it('reaches the start call from one hook and nowhere else', () => {
    expect(using('openCloud(')).toEqual(['src/cloud/open.ts', 'src/cloud/use-open.ts'].sort());
  });

  it('calls the hook from a press handler, never from an effect', () => {
    const calls = readFileSync(join(ROOT, 'app/(tabs)/projects.tsx'), 'utf8').split('\n').filter((line) => line.includes('cloud.open('));

    expect(calls).toHaveLength(1);
    expect(using('useOpenCloud').sort()).toEqual(['app/(tabs)/projects.tsx', 'src/cloud/use-open.ts'].sort());
  });

  it('does not start from the hook itself on mount', () => {
    const hook = readFileSync(join(ROOT, 'src/cloud/use-open.ts'), 'utf8');
    const effects = hook.match(/useEffect\(\(\) => \{[\s\S]*?\}, \[[^\]]*\]\)/g) ?? [];

    expect(effects.every((effect) => !effect.includes('openCloud') && !effect.includes('open('))).toBe(true);
  });
});
