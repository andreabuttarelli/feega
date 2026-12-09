import { describe, expect, it } from 'vitest';
import { pageEntries } from './content-pages';

const row = (route: string, over: Record<string, unknown> = {}) => ({ route, dynamic: false, current: false, examples: [], ...over });

describe('pageEntries', () => {
  it('names every page for a person', () => {
    expect(pageEntries([row('/'), row('/our-team')], [], '/').map((p) => p.title)).toEqual(['Home', 'Our team']);
  });

  it('adds the pages the site links to, once', () => {
    const entries = pageEntries([row('/')], ['/about.html', '/', '/about.html'], '/');

    expect(entries.map((p) => p.route)).toEqual(['/', '/about.html']);
  });

  it('marks the page being viewed', () => {
    expect(pageEntries([row('/')], ['/about.html'], '/about.html').map((p) => p.current)).toEqual([false, true]);
  });

  it('opens a page with parameters on its first example, or not at all', () => {
    const withExample = row('/blog/[slug]', { dynamic: true, examples: [{ path: '/blog/hello' }] });
    const without = row('/shop/[id]', { dynamic: true });

    expect(pageEntries([withExample, without], [], '/').map((p) => p.open)).toEqual(['/blog/hello', null]);
  });

  it('leaves out anything that is not a page of the site', () => {
    expect(pageEntries([row('/')], ['/#top', 'https://x.example/a', '/logo.png', '/feed.xml'], '/').map((p) => p.route)).toEqual(['/']);
  });
});

describe('pageEntries on a site with languages', () => {
  const locales = ['en', 'it'];
  const home = row('/[locale]', { dynamic: true, examples: [{ path: '/en' }] });
  const about = row('/[locale]/about', { dynamic: true, examples: [{ path: '/en/about' }] });

  it('lists a page once, named without its language', () => {
    const entries = pageEntries([home, about], ['/en', '/it', '/it/about'], '/it', locales);

    expect(entries.map((p) => [p.route, p.title])).toEqual([['/', 'Home'], ['/about', 'About']]);
  });

  it('opens each page in the language being viewed', () => {
    expect(pageEntries([home, about], ['/en', '/it'], '/it', locales).map((p) => p.open)).toEqual(['/it', '/it/about']);
    expect(pageEntries([home, about], ['/en', '/it'], '/en/about', locales).map((p) => p.open)).toEqual(['/en', '/en/about']);
  });

  it('marks the page being viewed whatever its language', () => {
    expect(pageEntries([home, about], [], '/it/about', locales).map((p) => p.current)).toEqual([false, true]);
  });

  it('leaves a site without languages as it was', () => {
    expect(pageEntries([row('/'), row('/about')], [], '/about').map((p) => [p.route, p.open])).toEqual([['/', '/'], ['/about', '/about']]);
  });
});
