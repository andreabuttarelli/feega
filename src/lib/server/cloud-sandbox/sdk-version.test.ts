import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')) as { packages: Record<string, unknown> };

describe('the sandbox SDK loads on Vercel functions', () => {
  it('does not pull @vercel/drives, whose CommonJS build requires an ES-only module and crashes every sandbox route on Vercel', () => {
    expect(Object.keys(lock.packages).filter((path) => path.endsWith('node_modules/@vercel/drives'))).toEqual([]);
  });
});
