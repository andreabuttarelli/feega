import { describe, expect, it, vi } from 'vitest';
import { Onboarding } from '../messages';
import { Goal, Phase, StepId, stepsFor, type Facts, type Welcome } from '../welcome/welcome';
import { memoryOnboardingStore } from './onboarding';
import { outcomeOf, welcomeHost, type Inventory, type SavedWelcome } from './welcome-host';

const FACTS: Facts = { framework: 'Vite', pages: ['/', '/a', '/b'], components: [], colours: [], fonts: [], dataFiles: [], running: true };

const ask = (...goals: Goal[]) => ({ goals, steps: stepsFor(goals, FACTS, ''), facts: FACTS, wish: '' });

type Setting = { made?: Partial<Record<keyof Inventory, string[]>>; saved?: SavedWelcome; talked?: boolean; state?: Onboarding };

function host({ made = {}, saved, talked = false, state }: Setting = {}) {
  const onboarding = state ? { ...memoryOnboardingStore(), read: async () => state } : memoryOnboardingStore();
  let stored = saved;
  let inventory: Inventory = { flows: [{ id: 'old', name: 'Old' }], boards: [], views: [] };
  const shown: Welcome[] = [];
  const all = (ids: string[] = []) => ids.map((id) => ({ id, name: id }));
  const setup = vi.fn(async (_text: string) => {
    inventory = { ...inventory, flows: [...inventory.flows, ...all(made.flows)], boards: all(made.boards), views: all(made.views) };

    return { reply: 'done' };
  });
  const stop = vi.fn(async () => undefined);
  const open = () =>
    welcomeHost({ onboarding, store: { load: () => stored, save: (next) => (stored = next) }, inventory: async () => inventory, clues: async () => [], dataFiles: async () => [], components: async () => [], drawn: async () => undefined, talked: () => talked, stop, setup, exchange: async () => undefined, shown: (welcome) => shown.push(welcome) });

  return { open, setup, stop, saved: () => stored, onboarding, last: () => shown.at(-1)! };
}

describe('the first opening', () => {
  it('starts no agent before the person says yes', async () => {
    const { open, setup, last } = host();
    await open().open();

    expect(last().phase).toBe(Phase.New);
    expect(setup).not.toHaveBeenCalled();
  });

  it('is not shown to a person who already went through it', async () => {
    const { open, onboarding, last } = host();
    await onboarding.markSeen();
    await open().open();

    expect(last().phase).toBe(Phase.Closed);
  });

  it('is shown once to a person who saw the old tour and never talked to an agent', async () => {
    const { open, last } = host({ state: Onboarding.Seen });
    await open().open();

    expect(last().phase).toBe(Phase.New);
  });

  it('is not shown to a person who already talks to agents here', async () => {
    const { open, last } = host({ state: Onboarding.Seen, talked: true });
    await open().open();

    expect(last().phase).toBe(Phase.Closed);
  });

  it('starts no agent for a goal that writes nothing', async () => {
    const { open, setup, last } = host();
    await open().start(ask(Goal.Interface));

    expect(setup).not.toHaveBeenCalled();
    expect(last().phase).toBe(Phase.Ready);
  });

  it('writes nothing after Later and asks only once more, in one line', async () => {
    const { open, setup, onboarding, last } = host();
    await open().later(ask(Goal.Paths));

    expect(setup).not.toHaveBeenCalled();
    expect(await onboarding.read()).toBe(Onboarding.Met);

    await open().open();
    expect(last()).toMatchObject({ phase: Phase.Partial, missing: { [StepId.Flows]: 2 } });

    await open().close();
    await open().open();
    expect(last().phase).toBe(Phase.Closed);
  });
});

describe('after the setup', () => {
  it('says what is ready and what is missing from what is really in the project', async () => {
    const { open, last } = host({ made: { flows: ['sign-up'], boards: ['start-here'] } });
    await open().start(ask(Goal.Paths, Goal.Boards));

    expect(last()).toMatchObject({ phase: Phase.Partial, missing: { [StepId.Flows]: 1 }, made: { [StepId.Board]: [{ id: 'start-here', name: 'start-here' }] } });
  });

  it('opens quietly the next time when nothing is missing', async () => {
    const { open, last } = host({ made: { boards: ['start-here'] } });
    await open().start(ask(Goal.Boards));
    await open().open();

    expect(last().phase).toBe(Phase.Closed);
  });

  it('ends a setup the editor was closed on, and offers to finish it', async () => {
    const left = { phase: Phase.Working, ...ask(Goal.Boards), before: { flows: [], boards: [], views: [] } };
    const { open, stop, saved, last } = host({ saved: left });
    await open().open();

    expect(stop).toHaveBeenCalledOnce();
    expect(saved()?.phase).toBe(Phase.Partial);
    expect(last()).toMatchObject({ phase: Phase.Partial, missing: { [StepId.Board]: 1 } });
  });

  it('does not count what was there before', () => {
    const steps = stepsFor([Goal.Boards], FACTS, '');
    const MINE: Inventory = { flows: [], boards: [{ id: 'mine', name: 'Mine' }], views: [] };

    expect(outcomeOf(steps, MINE, MINE).missing).toEqual({ [StepId.Board]: 1 });
  });
});
