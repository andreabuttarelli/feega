import { describe, expect, it } from 'vitest';
import { gate, signalKey } from './gate';
import { FlowState, IDLE_MS, SignalKind, agentFor, detect, type Facts } from './signal';

const quiet: Facts = { project: 'site', now: 1_000_000, baseline: { head: 'a', routes: ['/'] }, head: 'a', routes: ['/'], flowRoutes: [], lastEditAt: null, flows: [], failing: [], scores: [], design: null, offSystem: [], untracked: [] };

const CASES: { kind: SignalKind; facts: Partial<Facts>; route: string; fingerprint: string }[] = [
  { kind: SignalKind.BrokenFlow, facts: { flows: [{ slug: 'signup', route: '/signup', state: FlowState.Broken }] }, route: '/signup', fingerprint: 'signup:broken' },
  { kind: SignalKind.BrokenFlow, facts: { flows: [{ slug: 'signup', route: '/signup', state: FlowState.Recheck }] }, route: '/signup', fingerprint: 'signup:recheck' },
  { kind: SignalKind.FailingChecks, facts: { failing: [{ route: '/pricing', count: 3 }] }, route: '/pricing', fingerprint: '/pricing:3' },
  { kind: SignalKind.IdleSession, facts: { lastEditAt: 1_000_000 - IDLE_MS }, route: '/', fingerprint: `edit-${1_000_000 - IDLE_MS}` },
  { kind: SignalKind.NewCommits, facts: { head: 'b' }, route: '/', fingerprint: 'b' },
  { kind: SignalKind.ScoreDrop, facts: { scores: [{ route: '/', now: 70, before: 80 }] }, route: '/', fingerprint: '/:70' },
  { kind: SignalKind.DesignDrift, facts: { design: { docAt: 1, codeAt: 2 } }, route: '/', fingerprint: 'code-2' },
  { kind: SignalKind.Conformance, facts: { offSystem: [{ route: '/pricing', count: 2 }] }, route: '/pricing', fingerprint: '/pricing:2' },
  { kind: SignalKind.NewFlows, facts: { routes: ['/', '/checkout'] }, route: '/checkout', fingerprint: '/checkout' },
  { kind: SignalKind.AnalyticsCoverage, facts: { untracked: [{ route: '/pricing', action: 'cta-click' }] }, route: '/pricing', fingerprint: '/pricing:cta-click' }
];

describe('signal detectors', () => {
  it('an unchanged project emits nothing', () => {
    expect(detect(quiet)).toEqual([]);
  });

  it.each(CASES)('$kind emits one signal for $fingerprint', ({ kind, facts, route, fingerprint }) => {
    expect(detect({ ...quiet, ...facts })).toEqual([{ kind, project: 'site', route, fingerprint }]);
  });

  it.each([
    ['a passed flow', { flows: [{ slug: 's', route: '/s', state: FlowState.Passed }] }],
    ['a recent edit', { lastEditAt: 1_000_000 - IDLE_MS + 1 }],
    ['a small score dip', { scores: [{ route: '/', now: 78, before: 80 }] }],
    ['a first score', { scores: [{ route: '/', now: 10, before: null }] }],
    ['a new route that already has a flow', { routes: ['/', '/checkout'], flowRoutes: ['/checkout'] }],
    ['the first scan', { baseline: null, head: 'b', routes: ['/', '/x'] }]
  ])('stays silent for %s', (_, facts) => {
    expect(detect({ ...quiet, ...facts as Partial<Facts> })).toEqual([]);
  });

  it('every signal kind has an agent', () => {
    expect((Object.values(SignalKind) as SignalKind[]).map(agentFor).every(Boolean)).toBe(true);
  });
});

describe('gate', () => {
  const signal = detect({ ...quiet, head: 'b' })[0];

  it('turns a signal into one request for the role agent', () => {
    expect(gate([signal, signal], { proposals: [], requested: [] })).toEqual([{ agent: 'developer', signal }]);
  });

  it('drops a signal already requested', () => {
    expect(gate([signal], { proposals: [], requested: [signalKey(signal)] })).toEqual([]);
  });

  it('drops a signal whose fingerprint already has a proposal', () => {
    const proposal = { id: 'p', agent: 'Developer', project: 'site', route: signal.route, line: 'x', variant: 'v', signal: { kind: signal.kind, fingerprint: signal.fingerprint }, state: 'ready', at: 'now' } as never;

    expect(gate([signal], { proposals: [proposal], requested: [] })).toEqual([]);
  });
});
