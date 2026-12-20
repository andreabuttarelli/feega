import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import SiteFooter from './SiteFooter.svelte';

describe('the site footer', () => {
  const { body } = render(SiteFooter);

  it('renders a plain black footer without a city canvas', () => {
    expect(body).not.toContain('<canvas');
    expect(body).toContain('<footer');
  });

  it('keeps the wordmark and the links', () => {
    expect(body).toContain('class="mark');
    expect(body).toContain('href="/download"');
  });
});
