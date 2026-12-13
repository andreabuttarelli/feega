import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('hero install block', () => {
  it('shows no coffee link and no fact bullets', () => {
    const cta = readFileSync('src/lib/site/InstallCta.svelte', 'utf8');
    expect(cta).not.toContain('secondaryCtas');
    expect(cta).not.toContain('free, forever');
  });
});
