export enum SignalKind {
  BrokenFlow = 'broken-flow',
  FailingChecks = 'failing-checks',
  IdleSession = 'idle-session',
  NewCommits = 'new-commits',
  ScoreDrop = 'score-drop',
  DesignDrift = 'design-drift',
  Conformance = 'conformance',
  NewFlows = 'new-flows',
  AnalyticsCoverage = 'analytics-coverage'
}

export enum FlowState {
  Passed = 'passed',
  Broken = 'broken',
  Recheck = 'recheck'
}

export type Signal = { kind: SignalKind; project: string; route: string; fingerprint: string };

export type Baseline = { head: string | null; routes: string[] };

export type Facts = {
  project: string;
  now: number;
  baseline: Baseline | null;
  head: string | null;
  routes: string[];
  flowRoutes: string[];
  lastEditAt: number | null;
  flows: { slug: string; route: string; state: FlowState }[];
  failing: { route: string; count: number }[];
  scores: { route: string; now: number; before: number | null }[];
  design: { docAt: number; codeAt: number } | null;
  offSystem: { route: string; count: number }[];
  untracked: { route: string; action: string }[];
};

export const IDLE_MS = 10 * 60 * 1000;
export const SCORE_DROP_POINTS = 5;
const HOME = '/';

type Found = Pick<Signal, 'route' | 'fingerprint'>;

type Row = { agent: string; detect: (facts: Facts) => Found[] };

const at = (route: string, fingerprint: string): Found => ({ route, fingerprint });

export const SIGNALS: Record<SignalKind, Row> = {
  [SignalKind.BrokenFlow]: {
    agent: 'developer',
    detect: (facts) => facts.flows.filter((f) => f.state !== FlowState.Passed).map((f) => at(f.route, `${f.slug}:${f.state}`))
  },
  [SignalKind.FailingChecks]: {
    agent: 'developer',
    detect: (facts) => facts.failing.filter((f) => f.count > 0).map((f) => at(f.route, `${f.route}:${f.count}`))
  },
  [SignalKind.IdleSession]: {
    agent: 'designer',
    detect: (facts) => (facts.lastEditAt !== null && facts.now - facts.lastEditAt >= IDLE_MS ? [at(HOME, `edit-${facts.lastEditAt}`)] : [])
  },
  [SignalKind.NewCommits]: {
    agent: 'developer',
    detect: (facts) => (facts.head && facts.baseline?.head && facts.head !== facts.baseline.head ? [at(HOME, facts.head)] : [])
  },
  [SignalKind.ScoreDrop]: {
    agent: 'designer',
    detect: (facts) => facts.scores.filter((s) => s.before !== null && s.before - s.now >= SCORE_DROP_POINTS).map((s) => at(s.route, `${s.route}:${s.now}`))
  },
  [SignalKind.DesignDrift]: {
    agent: 'designer',
    detect: (facts) => (facts.design && facts.design.codeAt > facts.design.docAt ? [at(HOME, `code-${facts.design.codeAt}`)] : [])
  },
  [SignalKind.Conformance]: {
    agent: 'developer',
    detect: (facts) => facts.offSystem.filter((o) => o.count > 0).map((o) => at(o.route, `${o.route}:${o.count}`))
  },
  [SignalKind.NewFlows]: {
    agent: 'developer',
    detect: (facts) => {
      const known = new Set([...(facts.baseline?.routes ?? []), ...facts.flowRoutes]);

      return facts.baseline ? facts.routes.filter((route) => !known.has(route)).map((route) => at(route, route)) : [];
    }
  },
  [SignalKind.AnalyticsCoverage]: {
    agent: 'growth',
    detect: (facts) => facts.untracked.map((u) => at(u.route, `${u.route}:${u.action}`))
  }
};

export const agentFor = (kind: SignalKind): string => SIGNALS[kind].agent;

export function detect(facts: Facts): Signal[] {
  return (Object.values(SignalKind) as SignalKind[]).flatMap((kind) => SIGNALS[kind].detect(facts).map((found) => ({ kind, project: facts.project, ...found })));
}
