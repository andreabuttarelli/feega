import { describe, expect, it } from 'vitest';
import type { CanvasFrame } from './canvas-layout';
import { FocusKind, landingOf, type FocusWorld } from './flows-focus';
import type { FlowEdge } from './flows';
import type { RecordedCard } from './recorded-layout';
import { LinkKind } from '../host/route-links';
import { Size } from './sizes';

const frame = (route: string, x: number, y: number, extra: Partial<CanvasFrame> = {}): CanvasFrame => ({ key: `${route}::desktop`, route, size: Size.Desktop, dynamic: false, target: route, x, y, width: 1280, height: 800, pageHeight: 800, ...extra });
const card = (flow: string, index: number, x: number): RecordedCard => ({ key: `${flow}#${index}`, flow, index, step: index + 1, x, y: 5000, width: 720, height: 450, label: 'l', url: '/', image: null, failed: false, rect: null, viewport: { w: 1280, h: 800 } });
const link = (file: string, line: number) => ({ file, line, col: 1, kind: LinkKind.Attribute });

const world = (over: Partial<FocusWorld> = {}): FocusWorld => ({ frames: [frame('/', 0, 0), frame('/pricing', 2000, 0)], recorded: [card('onboarding', 0, 0), card('onboarding', 1, 880), card('other', 0, 0)], edges: [], ...over });

describe('landingOf a flow', () => {
  it('covers every card of the row, with room for its name above', () => {
    const landing = landingOf({ kind: FocusKind.Flow, slug: 'onboarding' }, world())!;

    expect(landing.bounds.x).toBe(0);
    expect(landing.bounds.width).toBe(880 + 720);
    expect(landing.bounds.y).toBeLessThan(5000);
    expect(landing.bounds.y + landing.bounds.height).toBe(5000 + 450);
    expect(landing.arrow).toBeNull();
  });

  it('has nowhere to land when the flow is missing', () => {
    expect(landingOf({ kind: FocusKind.Flow, slug: 'nope' }, world())).toBeNull();
  });
});

describe('landingOf a card', () => {
  it('finds a snapshot of a recorded flow by its pin key', () => {
    const landing = landingOf({ kind: FocusKind.Card, key: 'flow:onboarding#1' }, world())!;

    expect(landing.bounds).toMatchObject({ x: 880, y: 5000, width: 720, height: 450 });
  });

  it('finds a branch or state card by its frame key', () => {
    const branch = frame('/', 0, 900, { key: '/::branch:b1', height: 600 });
    const landing = landingOf({ kind: FocusKind.Card, key: '/::branch:b1' }, world({ frames: [frame('/', 0, 0), branch] }))!;

    expect(landing.bounds).toMatchObject({ x: 0, y: 900, width: 1280, height: 600 });
  });
});

describe('landingOf a source', () => {
  const edges: FlowEdge[] = [{ from: '/', to: '/pricing', link: link('src/routes/+page.svelte', 12) }];

  it('names the arrow that leaves that line and covers both pages', () => {
    const landing = landingOf({ kind: FocusKind.Source, route: '/', file: 'src/routes/+page.svelte', line: 12 }, world({ edges }))!;

    expect(landing.arrow).toBe('/>/pricing');
    expect(landing.bounds).toMatchObject({ x: 0, y: 0, width: 2000 + 1280 });
  });

  it('opens the nav group an element belongs to', () => {
    const nav: FlowEdge[] = [{ from: '/', to: '/pricing', link: link('src/routes/+layout.svelte', 7), nav: { id: 'src/routes/+layout.svelte:7>/pricing', count: 3, expanded: false } }];
    const landing = landingOf({ kind: FocusKind.Source, route: '/', file: 'src/routes/+layout.svelte', line: 7 }, world({ edges: nav }))!;

    expect(landing.expand).toBe('src/routes/+layout.svelte:7>/pricing');
  });

  it('shows just the page when nothing links from that line', () => {
    const landing = landingOf({ kind: FocusKind.Source, route: '/', file: 'src/routes/+page.svelte', line: 99 }, world({ edges }))!;

    expect(landing.arrow).toBeNull();
    expect(landing.bounds).toMatchObject({ x: 0, y: 0, width: 1280, height: 800 });
  });
});
