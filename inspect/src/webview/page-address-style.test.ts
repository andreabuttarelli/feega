import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const style = readFileSync(new URL('./PageAddress.svelte', import.meta.url), 'utf8');

describe('route field', () => {
  it('writes in the theme text colour, not the browser default', () => {
    const rule = style.match(/\.route \{([^}]*)\}/)?.[1] ?? '';

    expect(rule).toContain('color: var(--ui-text)');
  });
});
