import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import SiteFooter from './SiteFooter.svelte';

describe('the site footer', () => {
  const { body } = render(SiteFooter);

  it('draws the night city behind the whole footer, once', () => {
    expect(body.match(/<canvas/g)).toHaveLength(1);
    expect(body.indexOf('<canvas')).toBeLessThan(body.indexOf('<footer'));
  });

  it('keeps the wordmark and the links', () => {
    expect(body).toContain('class="mark');
    expect(body).toContain('href="/download"');
  });
});
