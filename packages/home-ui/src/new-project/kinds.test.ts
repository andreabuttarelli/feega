import { describe, expect, it } from 'vitest';
import { frameworkFor, requestKindOf, resolveFramework } from './kinds';
import { AUTOMATIC, Framework, RequestKind } from './model';

describe('automatic framework', () => {
  it.each([
    ['a site for my night train company, Nocturne', RequestKind.Site, Framework.Next],
    ['a dashboard to follow the orders of my bakery', RequestKind.Dashboard, Framework.ReactVite],
    ['a planner app for my week', RequestKind.App, Framework.ReactVite],
    ['a shop for my ceramics', RequestKind.Shop, Framework.Next],
    ['a blog about trains', RequestKind.Blog, Framework.Astro]
  ])('for %s', (text, kind, framework) => {
    expect(requestKindOf(text)).toBe(kind);
    expect(frameworkFor(text)).toBe(framework);
  });

  it('follows a framework named in the request', () => {
    expect(frameworkFor('a dashboard in Svelte')).toBe(Framework.SvelteKit);
    expect(frameworkFor('a blog with Nuxt')).toBe(Framework.Nuxt);
  });

  it('keeps a choice made in Options over the request', () => {
    expect(resolveFramework('a dashboard in Svelte', Framework.Vue)).toBe(Framework.Vue);
    expect(resolveFramework('a blog', AUTOMATIC)).toBe(Framework.Astro);
  });
});
