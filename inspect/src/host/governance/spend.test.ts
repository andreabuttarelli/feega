import { describe, expect, it } from 'vitest';
import { NO_LIMITS, spendGuard, type Ledger, type Limits } from './spend';

const DAY = Date.parse('2026-12-20T10:00:00Z');
const NEXT_DAY = Date.parse('2026-12-21T00:30:00Z');
const claude = { agent: 'claude', routine: 'chat' };

const guardOf = (limits: Limits, clock = { at: DAY }) => {
  const saved: Ledger[] = [];

  return { guard: spendGuard({ limits: () => limits, now: () => clock.at, load: () => undefined, save: (ledger) => void saved.push(ledger) }), clock, saved };
};

describe('the spending caps', () => {
  it('lets everything run when nothing is capped', () => {
    const { guard } = guardOf(NO_LIMITS);

    expect(Array.from({ length: 50 }, () => guard.admit(claude)).every((answer) => answer === null)).toBe(true);
  });

  it('stops an agent at its daily run cap and says so', () => {
    const { guard } = guardOf({ ...NO_LIMITS, agents: { claude: { runs: 2 } } });

    expect(guard.admit(claude)).toBeNull();
    expect(guard.admit(claude)).toBeNull();
    expect(guard.admit(claude)).toMatch(/claude.*2 of 2 runs/);
  });

  it('keeps another agent running', () => {
    const { guard } = guardOf({ ...NO_LIMITS, agents: { claude: { runs: 1 } } });
    guard.admit(claude);

    expect(guard.admit({ agent: 'codex', routine: 'chat' })).toBeNull();
  });

  it('caps a routine across every agent that runs it', () => {
    const { guard } = guardOf({ ...NO_LIMITS, routines: { wake: { runs: 1 } } });

    expect(guard.admit({ agent: 'claude', routine: 'wake' })).toBeNull();
    expect(guard.admit({ agent: 'codex', routine: 'wake' })).toMatch(/wake/);
  });

  it('caps the whole project across agents and routines', () => {
    const { guard } = guardOf({ ...NO_LIMITS, project: { runs: 2 } });
    guard.admit(claude);
    guard.admit({ agent: 'codex', routine: 'wake' });

    expect(guard.admit({ agent: 'gemini', routine: 'chat' })).toMatch(/project/);
  });

  it('refuses a new run once the tokens of the day are spent', () => {
    const { guard } = guardOf({ ...NO_LIMITS, agents: { claude: { tokens: 1000 } } });
    guard.admit(claude);
    guard.spent(claude, 1000);

    expect(guard.admit(claude)).toMatch(/1000 of 1000 tokens/);
  });

  it('tells a running agent when its tokens ran over', () => {
    const { guard } = guardOf({ ...NO_LIMITS, project: { tokens: 500 } });
    guard.admit(claude);

    expect(guard.spent(claude, 400)).toBeNull();
    expect(guard.spent(claude, 200)).toMatch(/project.*600 of 500 tokens/);
  });

  it('starts a fresh day at midnight UTC', () => {
    const { guard, clock } = guardOf({ ...NO_LIMITS, agents: { claude: { runs: 1 } } });
    guard.admit(claude);
    expect(guard.admit(claude)).not.toBeNull();

    clock.at = NEXT_DAY;

    expect(guard.admit(claude)).toBeNull();
  });

  it('keeps counting where it stopped after a restart', () => {
    const { guard, saved } = guardOf({ ...NO_LIMITS, agents: { claude: { runs: 1 } } });
    guard.admit(claude);
    const reopened = spendGuard({ limits: () => ({ ...NO_LIMITS, agents: { claude: { runs: 1 } } }), now: () => DAY, load: () => saved.at(-1), save: () => undefined });

    expect(reopened.admit(claude)).not.toBeNull();
  });

  it('does not count a refused run', () => {
    const { guard } = guardOf({ ...NO_LIMITS, agents: { claude: { runs: 1 } } });
    guard.admit(claude);
    guard.admit(claude);

    expect(guard.today().agents.claude.runs).toBe(1);
  });
});
