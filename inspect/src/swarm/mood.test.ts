import { describe, expect, it } from 'vitest';
import { AGENT_STEP_LIMIT, Meter, RULES, Signal, SLOW_PAGE_MS, Source, TRAIT_START, Trait, abandoned, applyDelta, limitAgent, signalsOf, startMood, worstDrop, type Glance, type MoodPoint, type StepFacts } from './mood';

const page = (url: string, extra: Partial<Glance> = {}): Glance => ({ url, text: 'hello', title: '', ...extra });
const facts = (over: Partial<StepFacts> = {}): StepFacts => ({ before: page('/'), now: page('/pricing'), visited: ['/'], moved: true, typed: false, outcomeOk: true, goalWords: ['pricing'], ...over });

describe('starting mood', () => {
  it('a skeptical first-time visitor starts with low patience', () => {
    expect(startMood(Trait.Skeptical).patience).toBeLessThan(startMood(Trait.Neutral).patience);
    expect(startMood(Trait.Eager).patience).toBeGreaterThan(startMood(Trait.Neutral).patience);
  });

  it('is a copy, not the table row', () => {
    const mood = startMood(Trait.Neutral);
    mood.patience = 0;

    expect(TRAIT_START[Trait.Neutral].patience).not.toBe(0);
  });
});

describe('applyDelta', () => {
  it('stays between 0 and 100', () => {
    const mood = applyDelta(startMood(), { patience: -500, frustration: 500 });

    expect(mood.patience).toBe(0);
    expect(mood.frustration).toBe(100);
  });
});

describe('limitAgent', () => {
  it('clamps each meter to 20 up or down per step', () => {
    expect(limitAgent({ patience: -90, frustration: 45, confusion: 5 })).toEqual({ patience: -AGENT_STEP_LIMIT, frustration: AGENT_STEP_LIMIT, confusion: 5 });
  });

  it('drops values that are not numbers', () => {
    expect(limitAgent({ patience: Number.NaN, satisfaction: 'x' as unknown as number })).toEqual({});
  });
});

describe('abandoned', () => {
  it('is true when patience reaches 0 or frustration reaches 100', () => {
    expect(abandoned({ ...startMood(), patience: 0 })).toBe(true);
    expect(abandoned({ ...startMood(), frustration: 100 })).toBe(true);
    expect(abandoned(startMood())).toBe(false);
  });
});

describe('signalsOf, one rule per real signal', () => {
  it('a slow page costs patience', () => {
    expect(signalsOf(facts({ now: page('/pricing', { loadMs: SLOW_PAGE_MS + 1 }) }))).toContain(Signal.SlowPage);
    expect(RULES[Signal.SlowPage].patience).toBeLessThan(0);
  });

  it('a page error or a 404 raises frustration', () => {
    expect(signalsOf(facts({ now: page('/x', { text: '404 Not Found' }) }))).toContain(Signal.PageError);
    expect(signalsOf(facts({ now: page('/', { text: 'Something went wrong' }) }))).toContain(Signal.PageError);
    expect(RULES[Signal.PageError].frustration).toBeGreaterThan(0);
  });

  it('an error that was already there is not counted twice', () => {
    expect(signalsOf(facts({ before: page('/', { text: 'Something went wrong' }), now: page('/', { text: 'Something went wrong' }) }))).not.toContain(Signal.PageError);
  });

  it('the same page again raises confusion', () => {
    expect(signalsOf(facts({ now: page('/'), before: page('/pricing'), visited: ['/', '/pricing'] }))).toContain(Signal.Revisit);
    expect(RULES[Signal.Revisit].confusion).toBeGreaterThan(0);
  });

  it('a step with no progress costs patience', () => {
    expect(signalsOf(facts({ now: page('/'), visited: ['/'] }))).toContain(Signal.NoProgress);
    expect(RULES[Signal.NoProgress].patience).toBeLessThan(0);
  });

  it('typing counts as progress', () => {
    expect(signalsOf(facts({ now: page('/'), typed: true }))).not.toContain(Signal.NoProgress);
  });

  it('a new page that matches the goal is progress and raises satisfaction', () => {
    const found = signalsOf(facts());

    expect(found).toContain(Signal.Progress);
    expect(found).not.toContain(Signal.NoProgress);
    expect(RULES[Signal.Progress].satisfaction).toBeGreaterThan(0);
  });

  it('reaching the goal is the biggest satisfaction', () => {
    expect(RULES[Signal.Success].satisfaction).toBeGreaterThan(RULES[Signal.Progress].satisfaction!);
  });

  it('has nothing to say about the first look', () => {
    expect(signalsOf(facts({ before: null }))).toEqual([]);
  });
});

describe('worstDrop', () => {
  const point = (step: number, url: string, patience: number, frustration: number): MoodPoint => ({ step, url, mood: { ...startMood(), patience, frustration }, reasons: [{ source: Source.Rule, reason: 'x' }] });

  it('is the page where the mood fell the most in one step', () => {
    const worst = worstDrop([point(1, '/', 70, 10), point(2, '/a', 65, 12), point(3, '/b', 30, 60), point(4, '/c', 25, 62)]);

    expect(worst?.url).toBe('/b');
  });

  it('is null when the mood never fell', () => {
    expect(worstDrop([point(1, '/', 50, 10), point(2, '/a', 60, 5)])).toBeNull();
  });
});

describe('meters', () => {
  it('has the four of the brief', () => {
    expect(Object.values(Meter)).toEqual(['patience', 'satisfaction', 'frustration', 'confusion']);
  });
});
