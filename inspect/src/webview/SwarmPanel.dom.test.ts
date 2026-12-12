import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { Source, startMood } from '../swarm/mood';
import { Buy } from '../swarm/verdict';
import { Screen } from './swarm-scenario';
import type { Summary } from './swarm-engine';
import SwarmPanel from './SwarmPanel.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const ada = { id: 'ada', name: 'Ada', goal: 'Find the price', screen: Screen.Phone, color: '#f60', initial: 'A' };
const point = (step: number, url: string) => ({ step, url, mood: startMood(), reasons: [{ source: Source.Rule, reason: 'x' }] });
const verdict = { wouldBuy: Buy.No, wouldSignUp: false, needFit: 3, price: null, trust: 2, topObjection: 'No price up front', changeMyMind: 'A free plan', quote: "I couldn't tell what it costs.", nps: 3 };
const summary: Summary = { personas: [{ persona: ada, success: false, steps: 3, summary: 'Abandoned at /pricing, step 3: no progress', abandoned: true, verdict, timeline: [point(1, '/'), point(2, '/pricing')], worst: point(2, '/pricing') }], findings: [] };

function show() {
  const copied: string[] = [];
  mounted = mount(SwarmPanel, { target: document.body, props: { summary, onfix: () => undefined, onclose: () => undefined, oncopy: (text: string) => copied.push(text) } });
  flushSync();

  return copied;
}

describe('the swarm panel with moods and verdicts', () => {
  it('shows the aggregate row on top', () => {
    show();

    expect(document.querySelector('[data-testid=swarm-aggregate]')?.textContent).toContain('No price up front');
  });

  it('shows the sparklines, the worst page, the quote and the badges of a persona', () => {
    show();

    expect(document.querySelectorAll('[data-testid=swarm-sparks] polyline')).toHaveLength(4);
    expect(document.querySelector('[data-testid=swarm-worst]')?.textContent).toContain('/pricing, step 2');
    expect(document.querySelector('[data-testid=swarm-quote]')?.textContent).toContain("couldn't tell");
    expect(document.querySelector('[data-testid=swarm-badges]')?.textContent).toContain('buy no');
    expect(document.querySelector('[data-testid=swarm-person]')?.textContent).toContain('Gave up');
  });

  it('copies the whole report as markdown', () => {
    const copied = show();
    document.querySelector<HTMLButtonElement>('[data-testid=swarm-copy]')!.click();
    flushSync();

    expect(copied[0]).toMatch(/^# UX test report/);
    expect(copied[0]).toContain('## Ada: Find the price');
  });
});
