import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import TimelineEvent from './TimelineEvent.svelte';

const event = { id: 'e1', event: 'edit', errorClass: 'timeout', at: '2026-12-03T10:00:05Z', current: false, params: [{ label: 'editor', value: 'npx' }, { label: 'os', value: 'darwin' }] };

const html = (current = false) => render(TimelineEvent, { props: { event: { ...event, current } } }).body;

describe('timeline event', () => {
  it('is collapsed by default, with the line showing time, event and class', () => {
    const body = html();

    expect(body).not.toMatch(/<details[^>]*\sopen/);
    expect(body).toContain('10:00:05');
    expect(body).toContain('edit');
    expect(body).toContain('timeout');
  });

  it('keeps the parameters in a key/value list inside the details', () => {
    expect(html()).toMatch(/<dl[\s\S]*<dt[^>]*>editor<\/dt>[\s\S]*?<dd[^>]*>npx<\/dd>/);
  });

  it('has no toggle when the event has no parameters', () => {
    const body = render(TimelineEvent, { props: { event: { ...event, params: [] } } }).body;

    expect(body).not.toContain('<details');
  });
});
