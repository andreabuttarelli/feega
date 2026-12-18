import { describe, expect, it } from 'vitest';
import { StepKind, type Flow } from '../host/flow-record';
import { Fault, FlowMark, StepStatus, markOf, marksOf, resultsOf, stepKey } from './flow-status';

const flow = (slug = 'f', count = 3): Flow => ({ name: slug, slug, start: '/', viewport: { w: 1, h: 1 }, steps: Array.from({ length: count }, (_, i) => ({ url: `/s${i}`, kind: StepKind.Click, label: 'l', src: null, rect: null, image: `${slug}/0${i}.webp` })) });

describe('resultsOf', () => {
  it('passes every step when nothing failed', () => {
    const results = resultsOf(flow(), null);

    expect(Object.values(results).map((r) => r.status)).toEqual([StepStatus.Passed, StepStatus.Passed, StepStatus.Passed]);
  });

  it('passes the steps before the broken one and leaves the ones after not run', () => {
    const results = resultsOf(flow(), { index: 1, fault: Fault.NotFound });

    expect([0, 1, 2].map((i) => results[stepKey('f', i)].status)).toEqual([StepStatus.Passed, StepStatus.Broken, StepStatus.NotRun]);
  });

  it('says why a step is broken', () => {
    const reason = (failure: Parameters<typeof resultsOf>[1]) => resultsOf(flow(), failure)[stepKey('f', 0)].reason;

    expect(reason({ index: 0, fault: Fault.NotFound })).toBe('Element not found');
    expect(reason({ index: 0, fault: Fault.WrongRoute, expected: '/a', got: '/b' })).toBe('Reached /b instead of /a');
    expect(reason({ index: 0, fault: Fault.Error })).toBe('The page did not answer');
    expect(reason({ index: 0, fault: Fault.External, got: 'https://oh.feega.app/login', detail: 'No browser found.' })).toBe('https://oh.feega.app/login is on another site and cannot be pictured. No browser found.');
  });

  it('marks the steps pictured on another site as passed and external', () => {
    const results = resultsOf(flow(), null, [1]);

    expect(results[stepKey('f', 0)]).toEqual({ status: StepStatus.Passed });
    expect(results[stepKey('f', 1)]).toEqual({ status: StepStatus.Passed, external: true });
  });
});

describe('markOf', () => {
  const none = {};
  const broken = resultsOf(flow(), { index: 0, fault: Fault.NotFound });
  const passed = resultsOf(flow(), null);

  it('is empty for a flow never replayed', () => {
    expect(markOf(flow(), none, new Set())).toBe(FlowMark.None);
  });

  it('is passed or broken after a replay', () => {
    expect(markOf(flow(), passed, new Set())).toBe(FlowMark.Passed);
    expect(markOf(flow(), broken, new Set())).toBe(FlowMark.Broken);
  });

  it('asks for a recheck over any earlier result when the flow was touched', () => {
    expect(markOf(flow(), passed, new Set(['f']))).toBe(FlowMark.Recheck);
    expect(markOf(flow(), none, new Set(['f']))).toBe(FlowMark.Recheck);
  });

  it('marks every flow by its slug', () => {
    expect(marksOf([flow('a'), flow('b')], passed, new Set(['b']))).toEqual({ a: FlowMark.None, b: FlowMark.Recheck });
  });
});
