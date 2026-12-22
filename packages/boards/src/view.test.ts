import { describe, expect, it } from 'vitest';
import { ViewStepKind, blankView, parseView, serializeView, type ViewState } from './view';

const pricing: ViewState = {
  route: '/pricing',
  device: 'phone',
  scroll: { top: 1240, inner: [{ selector: '[data-feega-src="a.tsx:4:3"]', top: 80, left: 0 }] },
  steps: [
    { kind: ViewStepKind.Click, label: "Click 'Monthly'", src: 'a.tsx:10:5' },
    { kind: ViewStepKind.Input, label: "Type in 'Email'", src: null, name: 'Email', value: 'a@b.co' }
  ]
};

describe('view state file', () => {
  it('round trips route, device, scroll and steps', () => {
    expect(parseView(serializeView(pricing))).toEqual(pricing);
  });

  it('starts at the top of the page with no steps', () => {
    expect(blankView('/about', 'tablet')).toEqual({ route: '/about', device: 'tablet', scroll: { top: 0, inner: [] }, steps: [] });
  });

  it('rejects content that is not a view', () => {
    expect(parseView('not json')).toBeNull();
    expect(parseView(JSON.stringify({ route: 'pricing' }))).toBeNull();
    expect(parseView(JSON.stringify({ route: 'https://evil.test/' }))).toBeNull();
  });

  it('drops steps of a kind that cannot be replayed and clamps a bad scroll', () => {
    const raw = { ...pricing, scroll: { top: -5, inner: [] }, steps: [...pricing.steps, { kind: 'eval', label: 'x', src: null }] };

    const read = parseView(JSON.stringify(raw))!;

    expect(read.steps).toHaveLength(2);
    expect(read.scroll.top).toBe(0);
  });
});

describe('scroll to an element by its text', () => {
  it('keeps the text and drops an empty one', () => {
    expect(parseView(JSON.stringify({ route: '/pricing', scroll: { top: 0, to: 'FAQ' } }))?.scroll.to).toBe('FAQ');
    expect(parseView(JSON.stringify({ route: '/pricing', scroll: { top: 0, to: '' } }))?.scroll).toEqual({ top: 0, inner: [] });
  });
});
