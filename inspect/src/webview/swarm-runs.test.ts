import { describe, expect, it } from 'vitest';
import { Buy } from '../swarm/verdict';
import { MAX_RUNS, parseRuns, pushRun, runOf } from './swarm-runs';
import { Screen } from './swarm-scenario';
import type { Summary } from './swarm-engine';

const verdict = (wouldBuy: Buy) => ({ wouldBuy, wouldSignUp: false, needFit: 3, price: null, trust: 2, topObjection: 'None', changeMyMind: 'x', quote: 'q', nps: 5 });
const row = (name: string, wouldBuy: Buy) => ({ persona: { id: name.toLowerCase(), name, goal: 'g', screen: Screen.Desktop, color: '#f60', initial: name[0] }, success: true, steps: 1, summary: 's', verdict: verdict(wouldBuy) });
const summary: Summary = { personas: [row('Ada', Buy.Yes), row('Bo', Buy.No), row('Cleo', Buy.Yes)], findings: [] };

describe('a finished run kept for later', () => {
  it('keeps the date, the names, how many would buy and the report', () => {
    const run = runOf(summary, 1000);

    expect(run).toMatchObject({ at: 1000, names: ['Ada', 'Bo', 'Cleo'], yes: 2, total: 3 });
    expect(run.report).toContain('Ada');
  });

  it('lists the newest first and keeps only the last ones', () => {
    const many = Array.from({ length: MAX_RUNS + 3 }, (_, at) => runOf(summary, at)).reduce(pushRun, []);

    expect(many).toHaveLength(MAX_RUNS);
    expect(many[0].at).toBe(MAX_RUNS + 2);
  });

  it('reads saved runs back and drops what is not a run', () => {
    const run = runOf(summary, 1000);

    expect(parseRuns(JSON.parse(JSON.stringify([run, { at: 'x' }, null])))).toEqual([run]);
    expect(parseRuns('nope')).toEqual([]);
  });
});
