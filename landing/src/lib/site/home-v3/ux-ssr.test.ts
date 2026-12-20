import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import UxSection from './UxSection.svelte';

describe('UxSection SSR', () => {
  it('renders flows, review cards, and custom views without touching browser globals', () => {
    const { body } = render(UxSection);

    expect(body).toContain('map every user and agent flow');
    expect(body).toContain('choices as easy as a swipe');
    expect(body).toContain('a self-improving harness');
  });
});
