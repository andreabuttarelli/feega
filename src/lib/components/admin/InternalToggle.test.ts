import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import InternalToggle from './InternalToggle.svelte';

const RANGE = { preset: '30d', from: '2026-11-06', to: '2026-12-05' };

const body = (props: { scope: string; ready: boolean; keep?: string; range?: typeof RANGE }) => render(InternalToggle, { props: { range: RANGE, keep: '', ...props } as never }).body;

describe('internal devices toggle', () => {
  it('marks the scope in use and links the other one', () => {
    const html = body({ scope: 'exclude', ready: true });

    expect(html).toMatch(/href="\?range=30d"[^>]*aria-current="true"[^>]*>Excluded/);
    expect(html).toContain('href="?range=30d&amp;internal=include"');
  });

  it('marks included when the url asks for it', () => {
    expect(body({ scope: 'include', ready: true })).toMatch(/href="\?range=30d&amp;internal=include"[^>]*aria-current="true"/);
  });

  it('keeps the other params and the custom range on both links', () => {
    const html = body({ scope: 'exclude', ready: true, keep: 'unit=devices&internal=include', range: { preset: 'custom', from: '2026-11-01', to: '2026-11-30' } });

    expect(html).toContain('href="?unit=devices&amp;range=custom&amp;from=2026-11-01&amp;to=2026-11-30"');
    expect(html).toContain('href="?unit=devices&amp;range=custom&amp;from=2026-11-01&amp;to=2026-11-30&amp;internal=include"');
  });

  it('says it is not available yet while the database lacks the list', () => {
    expect(body({ scope: 'exclude', ready: false })).toContain('Not available yet: the database update that holds the list is not applied.');
  });

  it('says nothing about availability when the list is there', () => {
    expect(body({ scope: 'exclude', ready: true })).not.toContain('Not available yet');
  });
});
