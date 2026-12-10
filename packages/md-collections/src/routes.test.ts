import { describe, expect, it } from 'vitest';
import { routeTemplate } from './routes';

describe('routeTemplate', () => {
  it('finds an Astro dynamic page', () => {
    expect(routeTemplate(['src/pages/blog/[...slug].astro', 'src/pages/index.astro'], 'blog')).toBe('/blog/{slug}');
  });

  it('finds a Next app route', () => {
    expect(routeTemplate(['app/posts/[slug]/page.tsx'], 'posts')).toBe('/posts/{slug}');
  });

  it('finds a SvelteKit route and ignores route groups', () => {
    expect(routeTemplate(['src/routes/(site)/blog/[slug]/+page.svelte'], 'blog')).toBe('/blog/{slug}');
  });

  it('is unknown when no dynamic route carries the name', () => {
    expect(routeTemplate(['src/pages/index.astro', 'src/pages/about.astro'], 'blog')).toBeNull();
  });
});
