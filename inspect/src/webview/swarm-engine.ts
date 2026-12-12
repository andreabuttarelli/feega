import type { MoodPoint } from '../swarm/mood';
import type { Verdict } from '../swarm/verdict';
import { Size } from './sizes';
import { Act, Screen, type Finding, type Persona, type Run, type Scenario, type Spot, type Step, type Target } from './swarm-scenario';

export const PACE = {
  moveMinMs: 600,
  moveMaxMs: 1200,
  crossCardMs: 1150,
  clickPauseMs: 700,
  hoverMs: 900,
  scrollMs: 1200,
  typeLeadMs: 300,
  typeCharMs: 80,
  typeMaxMs: 1800,
  gapMs: 350
};

const ENTRY: Spot = { x: 0.5, y: -0.1 };
const ARC_RATIO = 0.08;
const JITTER_SPAN_MS = 500;
const SIZE_OF: Record<Screen, Size> = { [Screen.Desktop]: Size.Desktop, [Screen.Phone]: Size.Phone };

export enum Phase {
  Waiting = 'waiting',
  Moving = 'moving',
  Acting = 'acting',
  Done = 'done'
}

export type Ref = { route: string; size: Size; target: Target };
export type Point = { x: number; y: number };
export type Segment = { persona: string; index: number; step: Step; moveStart: number; moveEnd: number; actEnd: number };
export type Timeline = { scenario: Scenario; segments: Segment[]; end: number };
export type Noted = Finding & { id: string; persona: Persona; size: Size };
export type Crossing = { from: string; to: string; persona: string };
export type PersonaState = { persona: Persona; phase: Phase; index: number; progress: number; from: Ref | null; to: Ref; findings: Noted[]; crossed: Crossing[] };
export type Due = { persona: string; index: number; step: Step };
export type PersonaRow = { persona: Persona; success: boolean; steps: number; summary: string; abandoned?: boolean; verdict?: Verdict; timeline?: MoodPoint[]; worst?: MoodPoint | null };

export type Summary = { personas: PersonaRow[]; findings: Noted[] };

const hashOf = (text: string): number => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);

const ease = (p: number): number => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);

export const refOf = (persona: Persona, step: Step): Ref => ({ route: step.route, size: SIZE_OF[persona.screen], target: step.target });

function moveMs(persona: Persona, run: Run, index: number): number {
  const crosses = index === 0 || run.steps[index - 1].route !== run.steps[index].route;
  if (crosses) {
    return PACE.crossCardMs;
  }

  return Math.min(PACE.moveMaxMs, PACE.moveMinMs + (hashOf(`${persona.id}:${index}`) % JITTER_SPAN_MS));
}

function actMs(step: Step): number {
  if (step.act === Act.Type) {
    return PACE.typeLeadMs + Math.min((step.value ?? '').length * PACE.typeCharMs, PACE.typeMaxMs) + PACE.clickPauseMs / 2;
  }
  const BY_ACT: Record<Exclude<Act, Act.Type>, number> = { [Act.Click]: PACE.clickPauseMs, [Act.Hover]: PACE.hoverMs, [Act.Scroll]: PACE.scrollMs };

  return BY_ACT[step.act];
}

export function compile(scenario: Scenario): Timeline {
  const segments: Segment[] = [];

  for (const run of scenario.runs) {
    const persona = scenario.personas.find((p) => p.id === run.persona)!;
    let clock = run.startMs;

    run.steps.forEach((step, index) => {
      const moveEnd = clock + moveMs(persona, run, index);
      const actEnd = moveEnd + actMs(step);
      segments.push({ persona: persona.id, index, step, moveStart: clock, moveEnd, actEnd });
      clock = actEnd + PACE.gapMs;
    });
  }

  return { scenario, segments, end: Math.max(0, ...segments.map((s) => s.actEnd)) };
}

const notedOf = (persona: Persona, run: Run): Noted[] => run.findings.map((finding, i) => ({ ...finding, id: `${persona.id}:${i}`, persona, size: SIZE_OF[persona.screen] }));

function stateOf(timeline: Timeline, run: Run, t: number): PersonaState {
  const persona = timeline.scenario.personas.find((p) => p.id === run.persona)!;
  const own = timeline.segments.filter((s) => s.persona === persona.id);
  const started = own.filter((s) => s.moveStart <= t);
  const current = started.at(-1) ?? own[0];
  const finished = own.at(-1)!.actEnd <= t;
  const to = refOf(persona, current.step);
  const from = current.index === 0 ? null : refOf(persona, own[current.index - 1].step);
  const settled = { findings: notedOf(persona, run).filter((f) => own[f.afterStep].actEnd <= t), crossed: own.filter((s) => s.step.to && s.moveEnd <= t).map((s) => ({ from: s.step.route, to: s.step.to!, persona: persona.id })) };
  const base = { persona, index: current.index, from, to, ...settled };

  if (started.length === 0) {
    return { ...base, phase: Phase.Waiting, progress: 0 };
  }
  if (finished) {
    return { ...base, phase: Phase.Done, progress: 1 };
  }
  if (t < current.moveEnd) {
    return { ...base, phase: Phase.Moving, progress: ease((t - current.moveStart) / (current.moveEnd - current.moveStart)) };
  }

  return { ...base, phase: Phase.Acting, progress: 1 };
}

export const stateAt = (timeline: Timeline, t: number): PersonaState[] => timeline.scenario.runs.map((run) => stateOf(timeline, run, t));

export const dueAt = (timeline: Timeline, from: number, to: number): Due[] =>
  timeline.segments.filter((s) => s.moveEnd > from && s.moveEnd <= to).map((s) => ({ persona: s.persona, index: s.index, step: s.step }));

export function cursorAt(state: PersonaState, resolve: (ref: Ref) => Point): Point | null {
  if (state.phase === Phase.Waiting) {
    return null;
  }
  const end = resolve(state.to);
  if (state.progress >= 1) {
    return end;
  }
  const start = resolve(state.from ?? { ...state.to, target: { at: ENTRY } });
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const bend = (hashOf(`${state.persona.id}:${state.index}`) % 2 === 0 ? 1 : -1) * ARC_RATIO * Math.sin(Math.PI * state.progress);

  return { x: start.x + dx * state.progress - dy * bend, y: start.y + dy * state.progress + dx * bend };
}

export function summaryOf(scenario: Scenario): Summary {
  const own = scenario.runs.map((run) => ({ run, persona: scenario.personas.find((p) => p.id === run.persona)! }));

  return {
    personas: own.map(({ run, persona }) => ({ persona, success: run.outcome.success, steps: run.steps.length, summary: run.outcome.summary })),
    findings: own.flatMap(({ run, persona }) => notedOf(persona, run))
  };
}
