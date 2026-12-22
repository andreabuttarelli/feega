import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { CORE } from './core-tests.mjs';

const tests = execFileSync('git', ['ls-files', '*.test.ts'], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').filter(Boolean);

describe('the core set', () => {
  it.each(Object.entries(CORE))('%s still names a test file', (_name, pattern) => {
    expect(tests.filter((file) => (pattern as RegExp).test(file)).length).toBeGreaterThan(0);
  });
});
