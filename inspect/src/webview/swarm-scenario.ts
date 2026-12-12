export enum Act {
  Hover = 'hover',
  Click = 'click',
  Scroll = 'scroll',
  Type = 'type'
}

export enum Screen {
  Desktop = 'desktop',
  Phone = 'phone'
}

export enum Severity {
  Friction = 'friction',
  Blocker = 'blocker'
}

export type Spot = { x: number; y: number };
export type Target = { text?: string; at: Spot };
export type Step = { act: Act; route: string; target: Target; to?: string; value?: string; by?: number };
export type Finding = { afterStep: number; route: string; at: Spot; note: string; severity: Severity };
export type Persona = { id: string; name: string; goal: string; screen: Screen; color: string; initial: string; seed?: string };
export type Outcome = { success: boolean; summary: string };
export type Run = { persona: string; startMs: number; steps: Step[]; findings: Finding[]; outcome: Outcome };
export type Scenario = { personas: Persona[]; runs: Run[] };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';
const isFraction = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const oneOf = <T extends string>(values: Record<string, T>, value: unknown): T | null => (Object.values(values).find((one) => one === value) as T | undefined) ?? null;

function spotOf(raw: unknown): Spot | null {
  return isObject(raw) && isFraction(raw.x) && isFraction(raw.y) ? { x: raw.x, y: raw.y } : null;
}

function stepOf(raw: unknown): Step | null {
  if (!isObject(raw) || !isObject(raw.target)) {
    return null;
  }
  const act = oneOf(Act, raw.act);
  const at = spotOf(raw.target.at);
  if (act === null || at === null || !isText(raw.route)) {
    return null;
  }

  return { act, route: raw.route, target: { ...(isText(raw.target.text) ? { text: raw.target.text } : {}), at }, ...(isText(raw.to) ? { to: raw.to } : {}), ...(typeof raw.value === 'string' ? { value: raw.value } : {}), ...(isFraction(raw.by) ? { by: raw.by } : {}) };
}

function findingOf(raw: unknown, steps: number): Finding | null {
  if (!isObject(raw)) {
    return null;
  }
  const at = spotOf(raw.at);
  const severity = oneOf(Severity, raw.severity);
  const afterStep = raw.afterStep;
  if (at === null || severity === null || !isText(raw.note) || !isText(raw.route) || !Number.isInteger(afterStep) || (afterStep as number) < 0 || (afterStep as number) >= steps) {
    return null;
  }

  return { afterStep: afterStep as number, route: raw.route, at, note: raw.note, severity };
}

function personaOf(raw: unknown): Persona | null {
  const screen = isObject(raw) ? oneOf(Screen, raw.screen) : null;
  if (!isObject(raw) || screen === null || !isText(raw.id) || !isText(raw.name) || !isText(raw.goal) || !isText(raw.color)) {
    return null;
  }

  return { id: raw.id, name: raw.name, goal: raw.goal, screen, color: raw.color, initial: isText(raw.initial) ? raw.initial : raw.name[0].toUpperCase() };
}

function runOf(raw: unknown, known: Set<string>): Run | null {
  if (!isObject(raw) || !isText(raw.persona) || !known.has(raw.persona) || !isFraction(raw.startMs) || !Array.isArray(raw.steps) || !isObject(raw.outcome)) {
    return null;
  }
  const steps = raw.steps.map(stepOf);
  const findings = (Array.isArray(raw.findings) ? raw.findings : []).map((one) => findingOf(one, steps.length));
  if (steps.length === 0 || steps.includes(null) || findings.includes(null) || typeof raw.outcome.success !== 'boolean' || !isText(raw.outcome.summary)) {
    return null;
  }

  return { persona: raw.persona, startMs: raw.startMs, steps: steps as Step[], findings: findings as Finding[], outcome: { success: raw.outcome.success, summary: raw.outcome.summary } };
}

export function parseScenario(text: string): Scenario | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(raw) || !Array.isArray(raw.personas) || !Array.isArray(raw.runs) || raw.personas.length === 0) {
    return null;
  }
  const personas = raw.personas.map(personaOf);
  if (personas.includes(null)) {
    return null;
  }
  const known = new Set((personas as Persona[]).map((p) => p.id));
  const runs = raw.runs.map((one) => runOf(one, known));

  return runs.includes(null) ? null : { personas: personas as Persona[], runs: runs as Run[] };
}
