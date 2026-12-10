import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('./CopyButton.svelte', import.meta.url), 'utf8');

describe('the copy button animation', () => {
  it('fades and scales the check in over 150ms', () => {
    expect(source).toMatch(/animation: check-in 150ms/);
    expect(source).toMatch(/@keyframes check-in/);
  });

  it('swaps instantly when the user prefers reduced motion', () => {
    expect(source).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*{\s*\.check\s*{\s*animation: none/);
  });
});
