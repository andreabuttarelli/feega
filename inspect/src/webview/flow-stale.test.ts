import { describe, expect, it } from 'vitest';
import { StepKind, type Flow } from '../host/flow-record';
import { touchedFlows } from './flow-stale';

const flow = (slug: string, urls: string[], src: string | null = null): Flow => ({ name: slug, slug, start: urls[0], viewport: { w: 1, h: 1 }, steps: urls.map((url) => ({ url, kind: StepKind.Click, label: 'l', src, rect: null, image: 'i' })) });

describe('touchedFlows', () => {
  const flows = [flow('onboarding', ['/', '/signup']), flow('blog', ['/blog/hello']), flow('menu', ['/'], 'src/lib/Menu.svelte:4:2')];

  it('finds the flows that pass through an edited page', () => {
    expect(touchedFlows(flows, ['src/routes/signup/+page.svelte'])).toEqual(['onboarding']);
  });

  it('matches a dynamic page to the address a flow recorded', () => {
    expect(touchedFlows(flows, ['src/routes/blog/[slug]/+page.svelte'])).toEqual(['blog']);
  });

  it('finds the flows that clicked an element of an edited file', () => {
    expect(touchedFlows(flows, ['src/lib/Menu.svelte'])).toEqual(['menu']);
  });

  it('ignores files that are no page and no clicked element', () => {
    expect(touchedFlows(flows, ['src/lib/util.ts', '.feega/flows/onboarding.json', 'src/routes/+layout.svelte'])).toEqual([]);
  });
});
