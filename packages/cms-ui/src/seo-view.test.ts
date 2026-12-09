import { describe, expect, it } from 'vitest';
import { SeoKey } from '@feega/site-text/seo/index';
import { addressOf, cardOf, Hint, hintOf, resultOf } from './seo-view';

describe('the SEO panel model', () => {
  it('counts against the title and description limits', () => {
    expect(hintOf(SeoKey.Title, '')).toMatchObject({ state: Hint.Empty, limit: 60 });
    expect(hintOf(SeoKey.Title, 'a'.repeat(60))).toMatchObject({ state: Hint.Good, count: 60 });
    expect(hintOf(SeoKey.Title, 'a'.repeat(61))).toMatchObject({ state: Hint.Long });
    expect(hintOf(SeoKey.Description, 'a'.repeat(156))).toMatchObject({ state: Hint.Long, limit: 155 });
    expect(hintOf(SeoKey.Canonical, 'https://a.co/').limit).toBeNull();
  });

  it('shows the result the way a search engine cuts it', () => {
    const out = resultOf('https://acme.com', '/blog/hello', 'a'.repeat(80), 'b'.repeat(200));

    expect(out.crumb).toBe('acme.com › blog › hello');
    expect(out.title).toHaveLength(60);
    expect(out.title.endsWith('…')).toBe(true);
    expect(out.description).toHaveLength(155);
    expect(resultOf('https://acme.com', '/', '', '').title).toBe('Untitled page');
  });

  it('resolves the social image against the preview base', () => {
    expect(addressOf('/og.png', 'http://localhost:3001/')).toBe('http://localhost:3001/og.png');
    expect(addressOf('https://cdn.co/a.png', 'http://localhost:3001')).toBe('https://cdn.co/a.png');
    expect(cardOf('https://acme.com', 'http://x', 'T', 'D', 'og.png')).toEqual({ host: 'ACME.COM', title: 'T', description: 'D', image: 'http://x/og.png' });
  });
});
