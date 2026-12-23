import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('add context sheet', () => {
  it('does not point to a Page tab that does not exist', () => {
    expect(readFileSync(`${__dirname}/PlusSheet.tsx`, 'utf8')).not.toContain('Page tab');
  });
});
