import { describe, expect, it } from 'vitest';
import { startMood, Source } from '../swarm/mood';
import { Buy } from '../swarm/verdict';
import { reportMarkdown } from './swarm-report';
import { Screen, Severity } from './swarm-scenario';
import type { Summary } from './swarm-engine';

const ada = { id: 'ada', name: 'Ada', goal: 'Find the price', screen: Screen.Phone, color: '#f60', initial: 'A' };
const verdict = { wouldBuy: Buy.No, wouldSignUp: false, needFit: 3, price: { reaction: 'expensive' as never, reason: '39 a month' }, trust: 2, topObjection: 'No price up front', changeMyMind: 'A free plan', quote: "Looks nice but I couldn't tell what it costs, so I left.", nps: 3 };
const point = (step: number, url: string) => ({ step, url, mood: { ...startMood(), frustration: 40 }, reasons: [{ source: Source.Rule, reason: 'page error' }] });

const summary: Summary = {
  personas: [{ persona: ada, success: false, steps: 3, summary: 'Abandoned at /pricing, step 3: no progress', abandoned: true, verdict, timeline: [point(1, '/'), point(2, '/pricing'), point(3, '/pricing')], worst: point(3, '/pricing') }],
  findings: [{ id: 'ada:0', persona: ada, route: '/pricing', size: 'desktop' as never, note: 'The price is hidden', severity: Severity.Blocker, afterStep: 2, at: { x: 0, y: 0 } }]
};

describe('reportMarkdown', () => {
  const text = reportMarkdown(summary);

  it('starts with the totals and the aggregate of the verdicts', () => {
    expect(text).toMatch(/^# UX test report/);
    expect(text).toContain('0 of 1 got what they came for');
    expect(text).toContain('Buy intent: 0 yes, 0 maybe, 1 no');
    expect(text).toContain('Most common objection: No price up front');
  });

  it('lists each persona with result, path, mood, worst page, verdict and the quote', () => {
    expect(text).toContain('## Ada: Find the price');
    expect(text).toContain('Result: abandoned');
    expect(text).toContain('Path: / → /pricing');
    expect(text).toContain('frustration 40');
    expect(text).toContain('Mood dropped most at /pricing, step 3');
    expect(text).toContain('Top objection: No price up front');
    expect(text).toContain("> Looks nice but I couldn't tell what it costs, so I left.");
  });

  it('lists the findings', () => {
    expect(text).toContain('- Ada on /pricing (blocker): The price is hidden');
  });
});

describe('reportMarkdown without objections', () => {
  it('skips the objection line when the persona had none', () => {
    const quiet = { ...summary, personas: [{ ...summary.personas[0], verdict: { ...verdict, topObjection: 'None.' } }] };
    const text = reportMarkdown(quiet);

    expect(text).not.toContain('Top objection');
    expect(text).not.toContain('Most common objection');
  });
});
