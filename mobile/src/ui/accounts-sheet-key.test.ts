import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('the key sign in card', () => {
  const source = readFileSync(`${__dirname}/AccountsSheet.tsx`, 'utf8');

  it('offers the key page, a secure key field and continue', () => {
    expect(source).toContain('Get your key');
    expect(source).toContain('Paste your key');
    expect(source).toContain('secureTextEntry');
    expect(source).toContain('Continue');
    expect(source).toContain('[AccountMode.PasteKey]');
  });
});
