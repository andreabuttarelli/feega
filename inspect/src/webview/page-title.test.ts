import { describe, expect, it } from 'vitest';
import { pageTitle, withLocaleOf, withoutLocale } from './page-title';

describe('pageTitle', () => {
  const cases: [string, string][] = [
    ['/', 'Home'],
    ['/about.html', 'About'],
    ['/about', 'About'],
    ['/pricing/', 'Pricing'],
    ['/our-team', 'Our team'],
    ['/blog/[slug]', 'Blog page'],
    ['/[slug]', 'Page'],
    ['/docs/getting_started', 'Getting started']
  ];

  it.each(cases)('names %s %s', (route, title) => {
    expect(pageTitle(route)).toBe(title);
  });
});

describe('a locale segment is not a page', () => {
  const locales = ['en', 'it', 'pt-BR'];
  const cases: [string, string][] = [
    ['/it', 'Home'],
    ['/it/', 'Home'],
    ['/it/pricing', 'Pricing'],
    ['/pt-br/our-team', 'Our team'],
    ['/pricing', 'Pricing'],
    ['/italy', 'Italy'],
    ['/[locale]', 'Home'],
    ['/[locale]/about', 'About'],
    ['/[lang]/blog/[slug]', 'Blog page'],
    ['/[[lang]]/pricing', 'Pricing']
  ];

  it.each(cases)('names %s %s', (route, title) => {
    expect(pageTitle(route, locales)).toBe(title);
  });

  it('shows the path without the locale', () => {
    expect(withoutLocale('/it/pricing?x=1', locales)).toBe('/pricing?x=1');
    expect(withoutLocale('/it', locales)).toBe('/');
    expect(withoutLocale('/pricing', locales)).toBe('/pricing');
  });
});

describe('typing a path in the address keeps the language', () => {
  const locales = ['en', 'it'];

  it('puts the current locale back', () => {
    expect(withLocaleOf('/pricing', '/it/about', locales)).toBe('/it/pricing');
    expect(withLocaleOf('/', '/it/about', locales)).toBe('/it');
  });

  it('leaves a path that names its own locale or has none to keep', () => {
    expect(withLocaleOf('/en/pricing', '/it/about', locales)).toBe('/en/pricing');
    expect(withLocaleOf('/pricing', '/about', locales)).toBe('/pricing');
  });
});
