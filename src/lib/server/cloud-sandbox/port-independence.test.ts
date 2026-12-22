import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const PORT_FILES = ['provider.ts', 'policy.ts', 'limits.ts', 'cost.ts'];

describe('the provider port', () => {
  it.each(PORT_FILES)('%s imports nothing from a provider SDK', (file) => {
    const source = readFileSync(new URL(`./${file}`, import.meta.url), 'utf8');

    expect(source).not.toMatch(/from '@vercel\//);
  });
});
