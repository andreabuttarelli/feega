import { describe, expect, it } from 'vitest';
import { StepKind } from '../host/flow-record';
import { pathOf, pickFlow } from './phone-flow';

const step = (over: Partial<Parameters<typeof pathOf>[0]['flow']['steps'][number]> = {}) => ({ url: '/', kind: StepKind.Click, label: 'Click Get started', src: null, box: null, image: 'a.png', ...over });

const loaded = (slug: string, steps = [step()], images: Record<string, string> = { 'a.png': 'data:a' }) => ({
  flow: { name: slug.toUpperCase(), slug, start: '/', viewport: { w: 390, h: 844 }, steps },
  images
});

describe('pathOf', () => {
  it('starts at the page the flow starts on and lists each step after it', () => {
    const path = pathOf(loaded('signup', [step({ url: '/pricing', label: 'Click Pricing' }), step({ url: '/signup', kind: StepKind.Navigate, label: 'Go to /signup' })]));

    expect(path.map((one) => one.label)).toEqual(['start', 'Click Pricing', 'Go to /signup']);
    expect(path.map((one) => one.route)).toEqual(['/', '/pricing', '/signup']);
  });

  it('numbers the steps from one and leaves the start without a number', () => {
    const path = pathOf(loaded('signup', [step(), step()]));

    expect(path.map((one) => one.number)).toEqual([null, 1, 2]);
  });

  it('gives each step its picture when the flow has one', () => {
    const path = pathOf(loaded('signup', [step({ image: 'a.png' }), step({ image: 'missing.png' })]));

    expect(path.map((one) => one.image)).toEqual([null, 'data:a', null]);
  });

  it('leaves out steps a person never sees', () => {
    const path = pathOf(loaded('signup', [step({ kind: StepKind.Api, label: 'POST /x' }), step({ label: 'Click Go' })]));

    expect(path.map((one) => one.label)).toEqual(['start', 'Click Go']);
  });
});

describe('pickFlow', () => {
  const all = [loaded('a'), loaded('b')];

  it('takes the flow asked for', () => {
    expect(pickFlow(all, 'b')?.flow.slug).toBe('b');
  });

  it('takes the first when none is asked for or it is gone', () => {
    expect(pickFlow(all, null)?.flow.slug).toBe('a');
    expect(pickFlow(all, 'zzz')?.flow.slug).toBe('a');
  });

  it('gives nothing when there are no flows', () => {
    expect(pickFlow([], null)).toBeNull();
  });
});
