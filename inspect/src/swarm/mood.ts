export enum Meter {
  Patience = 'patience',
  Satisfaction = 'satisfaction',
  Frustration = 'frustration',
  Confusion = 'confusion'
}

export enum Trait {
  Neutral = 'neutral',
  Skeptical = 'skeptical',
  Hurried = 'hurried',
  Eager = 'eager'
}

export enum Signal {
  SlowPage = 'slow page',
  PageError = 'page error',
  Revisit = 'same page again',
  NoProgress = 'no progress',
  Progress = 'progress',
  Success = 'goal reached'
}

export enum Source {
  Start = 'start',
  Rule = 'rule',
  Agent = 'agent'
}

export type Mood = Record<Meter, number>;

export type Delta = Partial<Mood>;

export type MoodReport = { delta: Delta; reason: string };

export type MoodPoint = { step: number; url: string; mood: Mood; reasons: { source: Source; reason: string }[] };

export const METERS = Object.values(Meter);

export const MOOD_MAX = 100;
export const AGENT_STEP_LIMIT = 20;
export const SLOW_PAGE_MS = 2000;
export const ABANDON_FRUSTRATION = MOOD_MAX;

export const TRAIT_START: Record<Trait, Mood> = {
  [Trait.Neutral]: { patience: 70, satisfaction: 50, frustration: 10, confusion: 10 },
  [Trait.Skeptical]: { patience: 35, satisfaction: 40, frustration: 20, confusion: 15 },
  [Trait.Hurried]: { patience: 45, satisfaction: 50, frustration: 15, confusion: 10 },
  [Trait.Eager]: { patience: 85, satisfaction: 60, frustration: 5, confusion: 5 }
};

export const RULES: Record<Signal, Delta> = {
  [Signal.SlowPage]: { patience: -12 },
  [Signal.PageError]: { frustration: 25, satisfaction: -10 },
  [Signal.Revisit]: { confusion: 15 },
  [Signal.NoProgress]: { patience: -8 },
  [Signal.Progress]: { satisfaction: 12, frustration: -5 },
  [Signal.Success]: { satisfaction: 30, frustration: -15 }
};

export const ERROR_TEXT = /\b404\b|not found|went wrong|something broke|error|invalid|try again|failed/i;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

export const startMood = (trait: Trait = Trait.Neutral): Mood => ({ ...TRAIT_START[trait] });

export const applyDelta = (mood: Mood, delta: Delta): Mood => Object.fromEntries(METERS.map((meter) => [meter, clamp(mood[meter] + (delta[meter] ?? 0), 0, MOOD_MAX)])) as Mood;

export const limitAgent = (delta: Delta): Delta => Object.fromEntries(METERS.flatMap((meter) => (typeof delta[meter] === 'number' && Number.isFinite(delta[meter]) ? [[meter, clamp(delta[meter]!, -AGENT_STEP_LIMIT, AGENT_STEP_LIMIT)]] : []))) as Delta;

export const abandoned = (mood: Mood): boolean => mood.patience <= 0 || mood.frustration >= ABANDON_FRUSTRATION;

export type Glance = { url: string; loadMs?: number; text: string; title: string };

export type StepFacts = { before: Glance | null; now: Glance; visited: string[]; moved: boolean; typed: boolean; outcomeOk: boolean; goalWords: string[] };

const pathOf = (url: string) => url.split('?')[0];

const mentions = (glance: Glance, words: string[]) => {
  const hay = `${glance.url} ${glance.title}`.toLowerCase().replace(/[^a-z0-9]/g, '');

  return words.some((word) => hay.includes(word.toLowerCase().replace(/[^a-z0-9]/g, '')));
};

export function signalsOf(facts: StepFacts): Signal[] {
  const found: Signal[] = [];
  if (facts.before === null) {
    return found;
  }
  const changed = pathOf(facts.now.url) !== pathOf(facts.before.url);
  const seen = facts.visited.map(pathOf).includes(pathOf(facts.now.url));
  if ((facts.now.loadMs ?? 0) > SLOW_PAGE_MS) {
    found.push(Signal.SlowPage);
  }
  if (ERROR_TEXT.test(facts.now.text) && !ERROR_TEXT.test(facts.before.text)) {
    found.push(Signal.PageError);
  }
  if (changed && seen) {
    found.push(Signal.Revisit);
  }
  if (changed && !seen && mentions(facts.now, facts.goalWords)) {
    found.push(Signal.Progress);
  }
  const advanced = (changed && !seen) || facts.typed || facts.now.text !== facts.before.text;
  if (!advanced && !found.includes(Signal.PageError)) {
    found.push(Signal.NoProgress);
  }

  return found;
}

export function worstDrop(timeline: MoodPoint[]): MoodPoint | null {
  const score = (point: MoodPoint) => point.mood.patience + point.mood.satisfaction - point.mood.frustration - point.mood.confusion;
  let worst: { point: MoodPoint; drop: number } | null = null;
  for (let i = 1; i < timeline.length; i++) {
    const drop = score(timeline[i - 1]) - score(timeline[i]);
    if (drop > 0 && (worst === null || drop > worst.drop)) {
      worst = { point: timeline[i], drop };
    }
  }

  return worst?.point ?? null;
}
