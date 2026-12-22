import type { ModeView } from './agent-session';

export enum Phase {
  None = 'none',
  Offered = 'offered',
  Waiting = 'waiting',
  Switching = 'switching',
  Done = 'done',
  Failed = 'failed'
}

export type Target = { id: string; name: string };

export type Upgrade = { phase: Phase; to?: Target; reason?: string };

export enum Signal {
  Offer = 'offer',
  Click = 'click',
  Safe = 'safe',
  Succeeded = 'succeeded',
  Failed = 'failed'
}

export type Event = { signal: Signal.Offer; to: Target | null } | { signal: Signal.Click } | { signal: Signal.Safe } | { signal: Signal.Succeeded } | { signal: Signal.Failed; reason: string };

export const NO_UPGRADE: Upgrade = { phase: Phase.None };

export const targetOf = (model: ModeView | null): Target | null => (model ? { id: model.id, name: model.name } : null);

const offered = (to: Target | null): Upgrade => (to ? { phase: Phase.Offered, to } : NO_UPGRADE);

const offer = (state: Upgrade, to: Target | null): Upgrade => {
  if (state.phase === Phase.Switching || (state.phase === Phase.Waiting && to)) {
    return state;
  }
  if (state.phase === Phase.Failed && state.to?.id === to?.id) {
    return state;
  }

  return offered(to);
};

const WHEN_CLICKED: Partial<Record<Phase, (state: Upgrade) => Upgrade>> = {
  [Phase.Offered]: (state) => ({ phase: Phase.Waiting, to: state.to }),
  [Phase.Failed]: (state) => ({ phase: Phase.Waiting, to: state.to })
};

const TRANSITIONS: Record<Signal, (state: Upgrade, event: Event) => Upgrade> = {
  [Signal.Offer]: (state, event) => offer(state, (event as { to: Target | null }).to),
  [Signal.Click]: (state) => WHEN_CLICKED[state.phase]?.(state) ?? state,
  [Signal.Safe]: (state) => (state.phase === Phase.Waiting ? { phase: Phase.Switching, to: state.to } : state),
  [Signal.Succeeded]: (state) => (state.phase === Phase.Switching ? { phase: Phase.Done, to: state.to } : state),
  [Signal.Failed]: (state, event) => (state.phase === Phase.Switching ? { phase: Phase.Failed, to: state.to, reason: (event as { reason: string }).reason } : state)
};

export const advance = (state: Upgrade, event: Event): Upgrade => TRANSITIONS[event.signal](state, event);

export type Moment = { busy: boolean; opening: boolean; draining: boolean; subagents: boolean };

export const safeToSwitch = ({ busy, opening, draining, subagents }: Moment): boolean => !busy && !opening && !draining && !subagents;

export const nearestEffort = (values: string[], was: string, now: string[]): string | null => {
  if (now.includes(was)) {
    return was;
  }
  const at = values.indexOf(was);
  if (at < 0) {
    return null;
  }
  const ranked = now.map((value) => ({ value, rank: values.indexOf(value) })).filter((entry) => entry.rank >= 0);
  ranked.sort((a, b) => Math.abs(a.rank - at) - Math.abs(b.rank - at) || a.rank - b.rank);

  return ranked[0]?.value ?? null;
};
