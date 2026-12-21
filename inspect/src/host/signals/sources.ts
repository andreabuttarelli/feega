import type { ReadingField, Readings } from './readings';
import { SignalKind } from './signal';

export enum SourceState {
  Connected = 'connected',
  NotConnected = 'not-connected'
}

export type SourceStatus = { kind: SignalKind; source: string; state: SourceState; hint: string | null; at: number | null };

type Source = { source: string; field: ReadingField | null; hint: string };

const SOURCES: Record<SignalKind, Source> = {
  [SignalKind.BrokenFlow]: { source: 'Flow replays', field: 'flows', hint: 'Replay a flow from the Flows map.' },
  [SignalKind.FailingChecks]: { source: 'Page audit errors', field: 'failing', hint: 'Run a page score from the editor.' },
  [SignalKind.ScoreDrop]: { source: 'Page score', field: 'scores', hint: 'Run a page score from the editor.' },
  [SignalKind.Conformance]: { source: 'Design system check', field: 'offSystem', hint: 'No source yet.' },
  [SignalKind.AnalyticsCoverage]: { source: 'PostHog', field: 'untracked', hint: 'Connect PostHog from Connectors.' },
  [SignalKind.NewCommits]: { source: 'Git', field: null, hint: '' },
  [SignalKind.IdleSession]: { source: 'File edits', field: null, hint: '' },
  [SignalKind.DesignDrift]: { source: 'DESIGN.md and styles', field: null, hint: '' },
  [SignalKind.NewFlows]: { source: 'Routes', field: null, hint: '' }
};

export function sourcesOf(readings: Readings): SourceStatus[] {
  return (Object.values(SignalKind) as SignalKind[]).map((kind) => {
    const { source, field, hint } = SOURCES[kind];
    const at = field ? (readings[field]?.at ?? null) : null;
    const connected = field === null || at !== null;

    return { kind, source, state: connected ? SourceState.Connected : SourceState.NotConnected, hint: connected ? null : hint, at };
  });
}
