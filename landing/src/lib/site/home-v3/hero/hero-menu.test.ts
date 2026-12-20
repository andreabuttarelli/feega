import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const readCss = (rel: string): string => {
  const src = readFileSync(resolve(import.meta.dirname, rel), 'utf8');
  return src.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '';
};

const ruleBody = (css: string, selector: string): string => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
};

describe('InstallCta download menu overflow', () => {
  it('does not clip the hero download menu with overflow hidden on the left panel', () => {
    const css = readCss('./HeroBand.svelte');

    expect(ruleBody(css, '.panel')).not.toContain('overflow: hidden');
    expect(ruleBody(css, '.left')).toContain('overflow: visible');
    expect(ruleBody(css, '.art')).toContain('overflow: hidden');
  });

  it('does not clip the closing CTA download menu with overflow hidden on .closing', () => {
    const css = readCss('../FinalCta.svelte');

    expect(ruleBody(css, '.closing')).not.toContain('overflow: hidden');
  });
});
