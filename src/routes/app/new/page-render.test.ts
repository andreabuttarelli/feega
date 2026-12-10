import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import '$lib/i18n';
import Page from './+page.svelte';

const body = () => render(Page, { props: {} as never }).body;

describe('the /app/new page', () => {
  it('offers the six frameworks of the desktop and the four templates', () => {
    const html = body();

    for (const label of ['Next.js', 'Nuxt', 'SvelteKit', 'Astro', 'React (Vite)', 'Vue (Vite)', 'Blank', 'Landing', 'Portfolio', 'Dashboard']) {
      expect(html).toContain(`<span>${label}</span>`);
    }
  });

  it('cannot start without a name and says nothing is created on GitHub yet', () => {
    const html = body();

    expect(html).toMatch(/<button[^>]*disabled[^>]*data-testid="start-project"|<button[^>]*data-testid="start-project"[^>]*disabled/);
    expect(html).toContain('Nothing is created on GitHub until you choose Save to GitHub in the editor.');
  });
});
