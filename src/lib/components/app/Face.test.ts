import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import Face from './Face.svelte';

describe('Face', () => {
  it('shows the picture when there is one', () => {
    const { body } = render(Face, { props: { name: 'Ada Lovelace', url: 'https://s.co/a.webp' } });

    expect(body).toContain('<img src="https://s.co/a.webp"');
  });

  it('falls back to the initial of the name', () => {
    const { body } = render(Face, { props: { name: 'ada', url: null } });

    expect(body).not.toContain('<img');
    expect(body).toMatch(/>\s*a\s*</);
  });
});
