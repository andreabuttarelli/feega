import { describe, expect, it } from 'vitest';
import { MAX_PERSONAS, MAX_STEPS, SUGGESTED, personasOf } from './swarm-setup';
import { Screen } from './swarm-scenario';

describe('personasOf', () => {
  it('gives each goal a persona with a name, a colour, a device, a start page and a step limit', () => {
    const [ada, bo] = personasOf([{ goal: 'Sign up', screen: Screen.Desktop }, { goal: 'Find the price', screen: Screen.Phone }], '/');

    expect(ada).toMatchObject({ id: 'ada', name: 'Ada', initial: 'A', goal: 'Sign up', screen: Screen.Desktop, start: '/', maxSteps: MAX_STEPS });
    expect(bo).toMatchObject({ id: 'bo', screen: Screen.Phone });
    expect(ada.color).not.toBe(bo.color);
  });

  it('skips empty goals and trims the rest', () => {
    const list = personasOf([{ goal: '   ', screen: Screen.Desktop }, { goal: ' Sign up ', screen: Screen.Desktop }], '/');

    expect(list.map((p) => [p.id, p.goal])).toEqual([['ada', 'Sign up']]);
  });

  it('stops at the most personas a run can have', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ goal: `goal ${i}`, screen: Screen.Desktop }));

    expect(personasOf(many, '/')).toHaveLength(MAX_PERSONAS);
  });

  it('offers suggested personas with a goal and a device', () => {
    expect(SUGGESTED.length).toBeGreaterThan(1);
    expect(SUGGESTED.every((s) => s.goal !== '' && s.label !== '')).toBe(true);
  });
});

describe('personasOf with their own name and start page', () => {
  it('keeps the name and the start page a row brings, and falls back to the defaults', () => {
    const [named, plain] = personasOf([{ goal: 'Sign up', screen: Screen.Desktop, name: 'Mia', start: '/pricing' }, { goal: 'Contact', screen: Screen.Desktop }], '/');

    expect(named).toMatchObject({ id: 'mia', name: 'Mia', initial: 'M', start: '/pricing' });
    expect(plain).toMatchObject({ name: 'Bo', start: '/' });
  });
});

describe('personasOf with a persona profile', () => {
  const mood = { patience: 20, satisfaction: 50, frustration: 10, confusion: 30 };

  it('carries the starting mood and the brief to the live persona', () => {
    const [mia] = personasOf([{ goal: 'Sign up', screen: Screen.Desktop, mood, brief: 'Mia, founder' }], '/');

    expect(mia).toMatchObject({ mood, brief: 'Mia, founder' });
  });

  it('adds nothing when the row has no profile', () => {
    const [ada] = personasOf([{ goal: 'Sign up', screen: Screen.Desktop }], '/');

    expect('mood' in ada).toBe(false);
  });
});
