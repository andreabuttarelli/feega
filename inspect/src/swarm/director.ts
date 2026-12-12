import { Severity } from '../webview/swarm-scenario';
import { ActionKind, type Doing, type LivePersona, type Observation, type Outcome, type Pilot, type Result } from './types';

export type Card = {
  observe: (persona: LivePersona, step: number) => Promise<Observation>;
  perform: (persona: LivePersona, move: Doing) => Promise<Outcome>;
  note: (persona: LivePersona, text: string, severity: Severity, step: number) => Promise<void>;
  finish: (persona: LivePersona, result: Result) => Promise<void>;
};

export type Swarm = { personas: LivePersona[]; card: Card; pilot: Pilot; allowed: (url: string) => boolean; signal?: AbortSignal };

const OK = 'ok';
const FAILED = 'failed';
const REFUSED = 'go refused: that address is not allowed';
const STOPPED = 'Stopped before finishing';

const outOfSteps = (steps: number) => `Ran out of ${steps} steps without finishing`;

async function walk(persona: LivePersona, { card, pilot, allowed, signal }: Swarm): Promise<Result> {
  let last: string | null = null;

  for (let step = 1; step <= persona.maxSteps; step++) {
    if (signal?.aborted) {
      return { persona: persona.id, success: false, summary: STOPPED, steps: step - 1 };
    }
    const seen = await card.observe(persona, step);
    const move = await pilot.decide({ ...seen, persona, step, stepsLeft: persona.maxSteps - step, last }, (text, severity) => card.note(persona, text, severity, step));
    if (move.kind === ActionKind.Done) {
      return { persona: persona.id, success: move.success, summary: move.summary, steps: step };
    }
    if (move.kind === ActionKind.Go && !allowed(move.url)) {
      last = REFUSED;
      continue;
    }
    const outcome = await card.perform(persona, move);
    last = outcome.ok ? OK : (outcome.error ?? FAILED);
  }

  return { persona: persona.id, success: false, summary: outOfSteps(persona.maxSteps), steps: persona.maxSteps };
}

async function guarded(persona: LivePersona, swarm: Swarm): Promise<Result> {
  const result = await walk(persona, swarm).catch((error: unknown): Result => ({ persona: persona.id, success: false, summary: error instanceof Error ? error.message : String(error), steps: 0 }));
  await swarm.card.finish(persona, result);

  return result;
}

export const runSwarm = (swarm: Swarm): Promise<Result[]> => Promise.all(swarm.personas.map((persona) => guarded(persona, swarm)));
