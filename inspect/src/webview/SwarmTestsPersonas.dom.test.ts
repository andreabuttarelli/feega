import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { Device, type BuyerPersona } from '../personas/persona';
import { ReviewStatus, type ReviewNote } from '../personas/reviews';
import { Phase, type Summary } from './swarm-engine';
import { swarmDock, type DockSource } from './swarm-dock.svelte';
import { RunPhase } from './swarm-run.svelte';
import { Screen, Severity } from './swarm-scenario';
import { Size } from './sizes';
import { personasView } from './personas-view.svelte';
import SwarmTests from './SwarmTests.svelte';

let mounted: ReturnType<typeof mount> | null = null;

afterEach(() => {
  mounted && unmount(mounted);
  mounted = null;
  document.body.innerHTML = '';
});

const ada = { id: 'ada', name: 'Ada', goal: 'Find the price', screen: Screen.Phone, color: '#f60', initial: 'A' };
const summary: Summary = { personas: [{ persona: ada, success: false, steps: 2, summary: 'Lost' }], findings: [{ id: 'ada:0', persona: ada, size: Size.Phone, afterStep: 0, route: '/pricing', at: { x: 0, y: 0 }, note: 'No price', severity: Severity.Blocker }] };
const mia: BuyerPersona = { slug: 'mia', name: 'Mia', role: 'Designer', companyType: '', goals: 'Compare plans', frustrations: '', techSavvy: 3, device: Device.Phone, patience: 1, priceSensitivity: 3, wouldPay: '', notes: '' };
const note = (over: Partial<ReviewNote> = {}): ReviewNote => ({ id: 'r1', route: '/', persona: 'mia', device: 'phone', text: 'Hero too busy', severity: Severity.Friction, status: ReviewStatus.Open, at: 1, ...over });
const base = (over: Partial<DockSource> = {}): DockSource => ({ routes: ['/'], canReplay: false, phase: RunPhase.Idle, summary: null, cursors: [], start: () => undefined, stop: () => undefined, replay: () => undefined, focus: () => undefined, fix: () => undefined, ...over });

function show(source: DockSource | null, list: BuyerPersona[], notes: ReviewNote[], asked: string[] = []) {
  const dock = swarmDock();
  source && dock.attach(source);
  const personas = personasView();
  personas.listed(list);
  personas.noted(notes);
  mounted = mount(SwarmTests, { target: document.body, props: { dock, personas, onask: (prompt: string) => asked.push(prompt) } });
  flushSync();

  return { personas, dock };
}

const all = (testid: string) => [...document.querySelectorAll(`[data-testid="${testid}"]`)] as HTMLElement[];

describe('the tests tab with personas', () => {
  it('opens the personas screen from Manage personas', () => {
    const { personas } = show(base(), [], []);
    const revealed: string[] = [];
    personas.connect({ save: () => undefined, remove: () => undefined, update: () => undefined, removeNote: () => undefined, reveal: () => void revealed.push('personas') });

    all('personas-manage')[0].click();

    expect(revealed).toEqual(['personas']);
  });

  it('runs Try without agent with the saved personas, with their mood and brief', () => {
    const starts: Parameters<DockSource['start']>[] = [];
    show(base({ start: (...args) => void starts.push(args) }), [mia], []);

    all('swarm-start-demo')[0].click();

    expect(starts[0][0]).toMatchObject([{ name: 'Mia', goal: 'Compare plans', screen: Screen.Phone }]);
    expect(starts[0][0][0].mood?.patience).toBeLessThan(40);
  });

  it('keeps the demo goals when there are no personas', () => {
    const starts: Parameters<DockSource['start']>[] = [];
    show(base({ start: (...args) => void starts.push(args) }), [], []);

    all('swarm-start-demo')[0].click();

    expect(starts[0][0].length).toBeGreaterThan(1);
  });

  it('lists test notes and review notes in one list', () => {
    show(base({ phase: RunPhase.Done, summary }), [mia], [note()]);

    expect(all('finding').map((one) => one.dataset.kind)).toEqual(['test', 'review']);
    expect(all('swarm-finding')).toHaveLength(0);
  });

  it('filters the list by persona and by page', () => {
    show(base({ phase: RunPhase.Done, summary }), [mia], [note()]);
    const persona = all('findings-persona')[0] as HTMLSelectElement;

    persona.value = 'mia';
    persona.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(all('finding')).toHaveLength(1);

    persona.value = '';
    persona.dispatchEvent(new Event('change', { bubbles: true }));
    const route = all('findings-route')[0] as HTMLSelectElement;
    route.value = '/pricing';
    route.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
    expect(all('finding').map((one) => one.dataset.kind)).toEqual(['test']);
  });

  it('asks the agent to fix a review note and check it again', () => {
    const asked: string[] = [];
    show(base(), [mia], [note()], asked);

    all('finding-fix')[0].click();

    expect(asked[0]).toContain('Hero too busy');
    expect(asked[0]).toContain('feega_review_screen');
  });

  it('asks the agent to fix a test note', () => {
    const asked: string[] = [];
    show(base({ phase: RunPhase.Done, summary }), [], [], asked);

    all('finding-fix')[0].click();

    expect(asked[0]).toContain('No price');
  });

  it('offers a one click re-review on a note that may be fixed', () => {
    const asked: string[] = [];
    show(base(), [mia], [note({ status: ReviewStatus.MaybeFixed })], asked);

    all('finding-rereview')[0].click();

    expect(asked[0]).toMatch(/feega_review_screen/);
    expect(asked[0]).toContain('Hero too busy');
  });

  it('offers no re-review on a note that is still open', () => {
    show(base(), [mia], [note()]);

    expect(all('finding-rereview')).toHaveLength(0);
  });
});
