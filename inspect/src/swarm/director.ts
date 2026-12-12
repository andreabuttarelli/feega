import { Severity } from '../webview/swarm-scenario';
import { wantedWords } from './goal-words';
import { RULES, Signal, Source, abandoned, applyDelta, limitAgent, signalsOf, startMood, type Glance, type Mood, type MoodPoint } from './mood';
import { ActionKind, type Closing, type Doing, type LivePersona, type Move, type Observation, type Outcome, type Pilot, type Result } from './types';

export type Card = {
  observe: (persona: LivePersona, step: number) => Promise<Observation>;
  perform: (persona: LivePersona, move: Doing) => Promise<Outcome>;
  note: (persona: LivePersona, text: string, severity: Severity, step: number) => Promise<void>;
  mood: (persona: LivePersona, point: MoodPoint) => void;
  finish: (persona: LivePersona, result: Result) => Promise<void>;
};

export type Swarm = { personas: LivePersona[]; card: Card; pilot: Pilot; allowed: (url: string) => boolean; signal?: AbortSignal };

const OK = 'ok';
const FAILED = 'failed';
const REFUSED = 'go refused: that address is not allowed';
const STOPPED = 'Stopped before finishing';
const NO_REASON = 'lost patience';

const outOfSteps = (steps: number) => `Ran out of ${steps} steps without finishing`;

const pathOf = (url: string) => url.split('?')[0];

class Journey {
  mood: Mood;
  timeline: MoodPoint[] = [];
  visited: string[] = [];
  before: Glance | null = null;
  moved: Move | null = null;
  outcomeOk = true;

  constructor(readonly persona: LivePersona) {
    this.mood = persona.mood ?? startMood(persona.trait);
  }

  point(step: number, url: string): MoodPoint {
    const found = this.timeline.find((one) => one.step === step);
    if (found) {
      return found;
    }
    const made: MoodPoint = { step, url, mood: this.mood, reasons: step === 1 ? [{ source: Source.Start, reason: `starts ${this.persona.trait ?? 'neutral'}` }] : [] };
    this.timeline.push(made);

    return made;
  }

  apply(step: number, url: string, delta: Parameters<typeof applyDelta>[1], source: Source, reason: string, card: Card) {
    this.mood = applyDelta(this.mood, delta);
    const point = this.point(step, url);
    point.mood = this.mood;
    point.reasons.push({ source, reason });
    card.mood(this.persona, point);
  }

  lastReason(): string {
    return this.timeline.at(-1)?.reasons.filter((r) => r.source !== Source.Start).at(-1)?.reason ?? NO_REASON;
  }
}

async function walk(persona: LivePersona, { card, pilot, allowed, signal }: Swarm, journey: Journey): Promise<Result> {
  let last: string | null = null;
  const end = (steps: number, success: boolean, summary: string, extra: Partial<Result> = {}): Result => ({ persona: persona.id, success, summary, steps, timeline: journey.timeline, ...extra });

  async function giveUp(step: number, seen: Observation, say: Parameters<Pilot['decide']>[1]): Promise<Result> {
    const reason = journey.lastReason();
    const closing = await pilot.decide({ ...seen, persona, step, stepsLeft: 0, last, mood: journey.mood, abandoned: reason }, say).catch(() => null);
    const verdict = closing?.kind === ActionKind.Done ? closing.verdict : undefined;

    return end(step, false, `Abandoned at ${pathOf(seen.url)}, step ${step}: ${reason}`, { abandoned: true, ...(verdict ? { verdict } : {}) });
  }

  for (let step = 1; step <= persona.maxSteps; step++) {
    if (signal?.aborted) {
      return end(step - 1, false, STOPPED);
    }
    const seen = await card.observe(persona, step);
    const glance: Glance = { url: seen.url, loadMs: seen.loadMs, text: seen.text, title: seen.title };
    const point = journey.point(step, seen.url);
    card.mood(persona, point);
    const facts = { before: journey.before, now: glance, visited: journey.visited, moved: journey.moved !== null, typed: journey.moved?.kind === ActionKind.Type && journey.outcomeOk, outcomeOk: journey.outcomeOk, goalWords: wantedWords(persona.goal) };
    for (const found of signalsOf(facts)) {
      journey.apply(step, seen.url, RULES[found], Source.Rule, found, card);
    }
    journey.visited.push(seen.url);
    journey.before = glance;
    const say = (text: string, severity: Severity) => card.note(persona, text, severity, step);
    if (abandoned(journey.mood)) {
      return giveUp(step, seen, say);
    }
    const move = await pilot.decide({ ...seen, persona, step, stepsLeft: persona.maxSteps - step, last, mood: journey.mood }, say);
    if (move.mood) {
      journey.apply(step, seen.url, limitAgent(move.mood.delta), Source.Agent, move.mood.reason || 'agent judgement', card);
    }
    if (move.kind === ActionKind.Done) {
      move.success && journey.apply(step, seen.url, RULES[Signal.Success], Source.Rule, Signal.Success, card);
      const closing: Closing = move;

      return end(step, closing.success, closing.summary, closing.verdict ? { verdict: closing.verdict } : {});
    }
    if (abandoned(journey.mood)) {
      return giveUp(step, seen, say);
    }
    journey.moved = move;
    if (move.kind === ActionKind.Go && !allowed(move.url)) {
      last = REFUSED;
      journey.outcomeOk = false;
      continue;
    }
    const outcome = await card.perform(persona, move);
    journey.outcomeOk = outcome.ok;
    last = outcome.ok ? OK : (outcome.error ?? FAILED);
  }

  return end(persona.maxSteps, false, outOfSteps(persona.maxSteps));
}

async function guarded(persona: LivePersona, swarm: Swarm): Promise<Result> {
  const journey = new Journey(persona);
  const result = await walk(persona, swarm, journey).catch((error: unknown): Result => ({ persona: persona.id, success: false, summary: error instanceof Error ? error.message : String(error), steps: 0, timeline: journey.timeline }));
  await swarm.card.finish(persona, result);

  return result;
}

export const runSwarm = (swarm: Swarm): Promise<Result[]> => Promise.all(swarm.personas.map((persona) => guarded(persona, swarm)));
