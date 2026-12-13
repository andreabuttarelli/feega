import { describe, expect, it } from 'vitest';
import { ALTERNATIVES } from '..';
import { VS_ARTICLES } from './competitors';

const HTTPS = /^https:\/\//;

describe('the Feega vs pages', () => {
  it.each(Object.keys(VS_ARTICLES))('%s is in the alternatives, titled Feega vs, with the date on pricing', (slug) => {
    const page = ALTERNATIVES[slug];

    expect(page.heading).toMatch(/^Feega vs /);
    expect(page.rich?.snapshot).toContain('as of December 2026');
    expect(page.rich?.snapshot).toContain('Apache-2.0');
  });

  it.each(Object.entries(VS_ARTICLES))('%s links every row of the table to a source', (_, a) => {
    const rows = a.rich?.snapshot.match(/<tr>/g)?.length ?? 0;
    const links = a.rich?.snapshot.match(/<a href="https:\/\//g)?.length ?? 0;

    expect(links).toBeGreaterThanOrEqual((rows - 1) * 2);
    expect(a.sources.every((s) => HTTPS.test(s.href))).toBe(true);
  });
});
