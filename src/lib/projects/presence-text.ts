import { PresenceKind, SandboxPhase, type Presence } from './card';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

const AGO_UNITS = [
  { ms: DAY_MS, suffix: 'd' },
  { ms: HOUR_MS, suffix: 'h' },
  { ms: MINUTE_MS, suffix: 'm' }
];

function agoOf(iso: string, now: Date): string {
  const elapsed = now.getTime() - new Date(iso).getTime();
  const unit = AGO_UNITS.find((candidate) => elapsed >= candidate.ms);

  return unit ? `${Math.floor(elapsed / unit.ms)}${unit.suffix} ago` : 'just now';
}

const PHASE_TEXT: Record<SandboxPhase, (viewers: number) => string> = {
  [SandboxPhase.Running]: (viewers) => `Running · ${viewers} viewing`,
  [SandboxPhase.Starting]: () => 'Starting…',
  [SandboxPhase.Paused]: () => 'Paused'
};

const TEXT: { [K in PresenceKind]: (presence: Extract<Presence, { kind: K }>, now: Date) => string } = {
  [PresenceKind.Local]: (p) => `${p.who} · running on ${p.device}`,
  [PresenceKind.Cloud]: (p) => `${p.who} · editing in Cloud`,
  [PresenceKind.Sandbox]: (p) => PHASE_TEXT[p.phase](p.viewers),
  [PresenceKind.Idle]: (p, now) => (p.at && p.who ? `Last edited ${agoOf(p.at, now)} by ${p.who}` : 'Not edited yet')
};

export function presenceText(presence: Presence, now: Date): string {
  return (TEXT[presence.kind] as (p: Presence, now: Date) => string)(presence, now);
}
