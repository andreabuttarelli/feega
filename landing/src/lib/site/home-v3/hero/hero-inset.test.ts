import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const PHONE_QUERY = '@media (max-width: 1099px)';
const DESKTOP_QUERY = '@media (min-width: 1100px)';

const phoneCss = (): string => {
  const src = readFileSync(resolve(import.meta.dirname, 'HeroBand.svelte'), 'utf8');
  const from = src.indexOf(PHONE_QUERY);

  return src.slice(from, src.indexOf(DESKTOP_QUERY, from));
};

describe('hero mockup on phones', () => {
  it('insets the window from the top of its box', () => {
    expect(phoneCss()).toMatch(/\.window\s*\{[^}]*top:\s*[1-9]\d*%/);
  });

  it('draws a title bar in proportion to the scaled editor', () => {
    const css = phoneCss();

    expect(css).toMatch(/\.titlebar\s*\{[^}]*height:\s*(?:[1-9]|1[0-4])px/);
    expect(css).toMatch(/\.titlebar i\s*\{[^}]*width:\s*[1-5]px/);
  });
});
