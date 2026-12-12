import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Act, Screen, Severity, parseScenario } from './swarm-scenario';

const persona = { id: 'marta', name: 'Marta', goal: 'wants the price', screen: 'phone', color: '#ff6a1a' };
const step = { act: 'click', route: '/', target: { text: 'Pricing', at: { x: 0.5, y: 0.1 } }, to: '/pricing' };
const run = { persona: 'marta', startMs: 0, steps: [step], findings: [{ afterStep: 0, route: '/pricing', at: { x: 0.4, y: 0.3 }, note: 'Price is hidden', severity: 'friction' }], outcome: { success: true, summary: 'Found the price' } };
const text = (scenario: object) => JSON.stringify(scenario);

describe('parseScenario', () => {
  it('reads personas and runs and defaults the initial from the name', () => {
    const scenario = parseScenario(text({ personas: [persona], runs: [run] }));

    expect(scenario?.personas[0]).toMatchObject({ id: 'marta', initial: 'M', screen: Screen.Phone });
    expect(scenario?.runs[0].steps[0].act).toBe(Act.Click);
    expect(scenario?.runs[0].findings[0].severity).toBe(Severity.Friction);
  });

  it('refuses text that is not JSON', () => {
    expect(parseScenario('{nope')).toBeNull();
  });

  it('refuses a run for a persona nobody defined', () => {
    expect(parseScenario(text({ personas: [persona], runs: [{ ...run, persona: 'ghost' }] }))).toBeNull();
  });

  it('refuses an act it does not know', () => {
    expect(parseScenario(text({ personas: [persona], runs: [{ ...run, steps: [{ ...step, act: 'teleport' }] }] }))).toBeNull();
  });

  it('refuses a finding that hangs on a step that does not exist', () => {
    const lost = { ...run.findings[0], afterStep: 4 };

    expect(parseScenario(text({ personas: [persona], runs: [{ ...run, findings: [lost] }] }))).toBeNull();
  });

  it('refuses a scenario without personas', () => {
    expect(parseScenario(text({ personas: [], runs: [] }))).toBeNull();
  });
});

describe('the sveltekit-css scenario', () => {
  it('is one the app accepts, with every persona running', () => {
    const scenario = parseScenario(readFileSync(new URL('../../test/fixtures/sveltekit-css/.feega/swarm.json', import.meta.url), 'utf8'));

    expect(scenario?.personas.map((p) => p.id)).toEqual(scenario?.runs.map((r) => r.persona));
    expect(scenario?.personas.length).toBeGreaterThanOrEqual(3);
  });
});
