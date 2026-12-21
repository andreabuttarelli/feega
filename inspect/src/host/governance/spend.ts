export type Caps = { runs?: number; tokens?: number };

export type Limits = { project: Caps; agents: Record<string, Caps>; routines: Record<string, Caps> };

export type Tally = { runs: number; tokens: number };

export type Ledger = { day: string; project: Tally; agents: Record<string, Tally>; routines: Record<string, Tally> };

export type Who = { agent: string; routine: string };

export type SpendGuard = {
  admit: (who: Who) => string | null;
  spent: (who: Who, tokens: number) => string | null;
  today: () => Ledger;
};

type Deps = { limits: () => Limits; now: () => number; load: () => Ledger | undefined; save: (ledger: Ledger) => unknown };

enum Scope {
  Project = 'project',
  Agent = 'agent',
  Routine = 'routine'
}

enum Resource {
  Runs = 'runs',
  Tokens = 'tokens'
}

export const NO_LIMITS: Limits = { project: {}, agents: {}, routines: {} };

export const DEFAULT_LIMITS: Limits = { project: { runs: 200, tokens: 20_000_000 }, agents: {}, routines: {} };

export const ROUTINE_CHAT = 'chat';

export const ROUTINE_WAKE = 'wake';

const NONE: Tally = { runs: 0, tokens: 0 };

const dayOf = (now: number): string => new Date(now).toISOString().slice(0, 10);

const emptyLedger = (day: string): Ledger => ({ day, project: NONE, agents: {}, routines: {} });

const bumped = (tally: Tally | undefined, by: Partial<Tally>): Tally => ({ runs: (tally?.runs ?? 0) + (by.runs ?? 0), tokens: (tally?.tokens ?? 0) + (by.tokens ?? 0) });

const add = (ledger: Ledger, who: Who, by: Partial<Tally>): Ledger => ({
  ...ledger,
  project: bumped(ledger.project, by),
  agents: { ...ledger.agents, [who.agent]: bumped(ledger.agents[who.agent], by) },
  routines: { ...ledger.routines, [who.routine]: bumped(ledger.routines[who.routine], by) }
});

type Reading = { scope: Scope; name: string; caps: Caps; tally: Tally };

const readings = (ledger: Ledger, limits: Limits, who: Who): Reading[] => [
  { scope: Scope.Project, name: 'project', caps: limits.project, tally: ledger.project },
  { scope: Scope.Agent, name: who.agent, caps: limits.agents[who.agent] ?? {}, tally: ledger.agents[who.agent] ?? NONE },
  { scope: Scope.Routine, name: who.routine, caps: limits.routines[who.routine] ?? {}, tally: ledger.routines[who.routine] ?? NONE }
];

const SUBJECT: Record<Scope, (name: string) => string> = {
  [Scope.Project]: () => 'the project',
  [Scope.Agent]: (name) => name,
  [Scope.Routine]: (name) => `the ${name} routine`
};

const sentence = ({ scope, name }: Reading, resource: Resource, used: number, cap: number): string =>
  `Daily cap reached: ${SUBJECT[scope](name)} used ${used} of ${cap} ${resource} today. It resumes tomorrow, or raise the cap in .feega/governance.json.`;

type Check = { resource: Resource; over: (tally: Tally, cap: number) => boolean };

function firstBreach(ledger: Ledger, limits: Limits, who: Who, checks: Check[]): string | null {
  for (const reading of readings(ledger, limits, who)) {
    for (const { resource, over } of checks) {
      const cap = reading.caps[resource];
      if (cap !== undefined && over(reading.tally, cap)) {
        return sentence(reading, resource, reading.tally[resource], cap);
      }
    }
  }

  return null;
}

const BEFORE_RUN: Check[] = [
  { resource: Resource.Runs, over: (tally, cap) => tally.runs >= cap },
  { resource: Resource.Tokens, over: (tally, cap) => tally.tokens >= cap }
];

const DURING_RUN: Check[] = [{ resource: Resource.Tokens, over: (tally, cap) => tally.tokens > cap }];

export function spendGuard({ limits, now, load, save }: Deps): SpendGuard {
  let ledger: Ledger | undefined;

  const today = (): Ledger => {
    const day = dayOf(now());
    ledger = ledger ?? load();
    if (ledger?.day !== day) {
      ledger = emptyLedger(day);
    }

    return ledger;
  };

  const keep = (next: Ledger) => {
    ledger = next;
    save(next);
  };

  return {
    today,
    admit: (who) => {
      const refusal = firstBreach(today(), limits(), who, BEFORE_RUN);
      if (refusal === null) {
        keep(add(today(), who, { runs: 1 }));
      }

      return refusal;
    },
    spent: (who, tokens) => {
      keep(add(today(), who, { tokens }));

      return firstBreach(today(), limits(), who, DURING_RUN);
    }
  };
}
