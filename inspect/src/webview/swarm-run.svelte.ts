import type { PageRect } from './flow-replay';
import type { Mood } from '../swarm/mood';
import { Act, type Persona, type Scenario, type Step } from './swarm-scenario';
import { PACE, Phase, compile, cursorAt, dueAt, refOf, stateAt, summaryOf, type Noted, type Point, type Ref, type Summary, type Timeline } from './swarm-engine';

export const TAIL_MS = 2500;

export enum RunPhase {
  Idle = 'idle',
  Preparing = 'preparing',
  Running = 'running',
  Done = 'done'
}

export type Box = { x: number; y: number; width: number; height: number };
export type Cursor = { persona: Persona; point: Point; phase: Phase; mood?: Mood; crumbs?: string[] };

export type SwarmPort = {
  now: () => number;
  frames: (next: (at: number) => void) => () => void;
  sleep: (ms: number) => Promise<void>;
  box: (route: string, size: Ref['size']) => Box | null;
  locate: (ref: Ref) => Promise<PageRect | null>;
  prepare: (scenario: Scenario) => Promise<void>;
  act: (ref: Ref, step: Step) => Promise<void>;
};

const keyOf = (ref: Ref) => `${ref.route}|${ref.size}|${ref.target.text ?? ''}`;
const EMPTY: Box = { x: 0, y: 0, width: 0, height: 0 };

export function swarmRun(port: SwarmPort) {
  let phase = $state(RunPhase.Idle);
  let cursors = $state<Cursor[]>([]);
  let notes = $state<Noted[]>([]);
  let lit = $state<Record<string, string[]>>({});
  let summary = $state<Summary | null>(null);
  let timeline: Timeline | null = null;
  let located = new Map<string, PageRect>();
  let startedAt = 0;
  let last = 0;
  let cancel: (() => void) | null = null;

  function resolve(ref: Ref): Point {
    const box = port.box(ref.route, ref.size) ?? EMPTY;
    const rect = located.get(keyOf(ref));
    if (rect) {
      return { x: box.x + rect.x + rect.w / 2, y: box.y + rect.y + rect.h / 2 };
    }

    return { x: box.x + ref.target.at.x * box.width, y: box.y + ref.target.at.y * box.height };
  }

  async function type(ref: Ref, step: Step) {
    const value = step.value ?? '';
    for (let i = 1; i <= value.length; i++) {
      await port.act(ref, { ...step, value: value.slice(0, i) });
      await port.sleep(PACE.typeCharMs);
    }
  }

  async function perform(personaId: string, step: Step) {
    const persona = timeline!.scenario.personas.find((p) => p.id === personaId)!;
    const ref = refOf(persona, step);
    await (step.act === Act.Type ? type(ref, step) : port.act(ref, step)).catch(() => undefined);
  }

  function litOf(crossings: { from: string; to: string }[], colors: string[]): Record<string, string[]> {
    const edges: Record<string, string[]> = {};
    crossings.forEach((c, i) => (edges[`${c.from}>${c.to}`] = [...(edges[`${c.from}>${c.to}`] ?? []), colors[i]]));

    return edges;
  }

  function show(at: number) {
    const states = stateAt(timeline!, at);
    const crossed = states.flatMap((s) => s.crossed.map((c) => ({ ...c, color: s.persona.color })));
    cursors = states.flatMap((state) => {
      const point = cursorAt(state, resolve);

      return point === null ? [] : [{ persona: state.persona, point, phase: state.phase }];
    });
    notes = states.flatMap((s) => s.findings);
    lit = litOf(crossed, crossed.map((c) => c.color));
  }

  function finish() {
    cancel?.();
    cancel = null;
    phase = RunPhase.Done;
    cursors = [];
    summary = summaryOf(timeline!.scenario);
  }

  function frame(now: number) {
    const at = now - startedAt;
    show(at);
    for (const due of dueAt(timeline!, last, at)) {
      void perform(due.persona, due.step);
    }
    last = at;
    if (at >= timeline!.end + TAIL_MS) {
      finish();
    }
  }

  function clear() {
    cancel?.();
    cancel = null;
    phase = RunPhase.Idle;
    cursors = [];
    notes = [];
    lit = {};
    summary = null;
    located = new Map();
  }

  return {
    get phase() {
      return phase;
    },
    get cursors() {
      return cursors;
    },
    get notes() {
      return notes;
    },
    get lit() {
      return lit;
    },
    get summary() {
      return summary;
    },
    async start(scenario: Scenario) {
      clear();
      phase = RunPhase.Preparing;
      timeline = compile(scenario);
      await port.prepare(scenario);
      const refs = timeline.segments.flatMap((s) => (s.step.target.text ? [refOf(scenario.personas.find((p) => p.id === s.persona)!, s.step)] : []));
      await Promise.all(refs.map(async (ref) => {
        const rect = await port.locate(ref);
        if (rect) {
          located.set(keyOf(ref), rect);
        }
      }));
      startedAt = port.now();
      last = 0;
      phase = RunPhase.Running;
      cancel = port.frames(frame);
    },
    stop: clear
  };
}
