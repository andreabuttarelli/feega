import { describe, expect, it } from 'vitest';
import { CanvasTarget } from '../agents/canvas-shot';
import { canvasShotOf, shotArrowOf, shotPlanOf, type ShotDeps, type ShotFrame, type ShotPlan, type ShotWorld } from './canvas-shot-plan';

const frame = (route: string, size: string, x: number): ShotFrame => ({ key: `${route}::${size}`, label: `${route} ${size}`, route, size, x, y: 0, width: 100, height: 200, url: 'data:image/png;base64,AA' });

const flows: ShotWorld = {
  focusedRoute: null,
  frames: [frame('/', 'desktop', 0), frame('/about', 'desktop', 500), frame('/about', 'phone', 700)],
  cards: [
    { key: 'flow:a#0', flow: 'signup', label: 'Signup', x: 0, y: 900, width: 100, height: 100, url: null },
    { key: 'flow:a#1', flow: 'signup', label: 'Done', x: 400, y: 900, width: 100, height: 100, url: null },
    { key: 'flow:b#0', flow: 'other', label: 'Other', x: 0, y: 1500, width: 100, height: 100, url: null }
  ],
  arrows: [
    { between: ['flow:a#0', 'flow:a#1'], d: 'M 90 950 H 400', head: 'M 400 950 Z', ring: { x: 20, y: 920, w: 60, h: 20 }, scrollMark: null, dot: { x: 80, y: 930 } }
  ]
};

const page: ShotWorld = { focusedRoute: '/about', frames: [frame('/about', 'desktop', 0), frame('/about', 'phone', 300)], cards: [], arrows: [] };

describe('framing a canvas screenshot', () => {
  it('takes everything on the Flows map when nothing is asked', () => {
    const plan = shotPlanOf(flows, { target: CanvasTarget.Flows });

    expect(plan).toMatchObject({ x: -48, y: -48, width: 896, height: 1696 });
  });

  it('frames the devices of one route', () => {
    const plan = shotPlanOf(flows, { target: CanvasTarget.Flows, focus: '/about' });

    expect(plan).toMatchObject({ x: 452, width: 396 });
    expect((plan as { tiles: unknown[] }).tiles).toHaveLength(2);
  });

  it('frames one flow by its id', () => {
    const plan = shotPlanOf(flows, { target: CanvasTarget.Flows, focus: 'signup' });

    expect((plan as { tiles: { key: string }[] }).tiles.map((t) => t.key)).toEqual(['flow:a#0', 'flow:a#1']);
  });

  it('draws the arrow between two cards of the shot, from the element it starts on', () => {
    const plan = shotPlanOf(flows, { target: CanvasTarget.Flows, focus: 'signup' });

    expect((plan as ShotPlan).arrows).toEqual(flows.arrows);
  });

  it('leaves out an arrow when one of its cards is not in the shot', () => {
    const plan = shotPlanOf({ ...flows, cards: flows.cards.slice(1) }, { target: CanvasTarget.Flows });

    expect((plan as ShotPlan).arrows).toEqual([]);
  });

  it('frames one device of the open page by its size', () => {
    const plan = shotPlanOf(page, { target: CanvasTarget.Page, focus: 'phone' });

    expect((plan as { tiles: { key: string }[] }).tiles.map((t) => t.key)).toEqual(['/about::phone']);
  });

  it('says which canvas to open when the other one is showing', () => {
    expect(shotPlanOf(page, { target: CanvasTarget.Flows })).toContain('Flows map is not open');
    expect(shotPlanOf(flows, { target: CanvasTarget.Page })).toContain('No page is open');
  });

  it('says what it could not find', () => {
    expect(shotPlanOf(flows, { target: CanvasTarget.Flows, focus: '/nope' })).toContain('/nope');
  });
});

describe('the canvas screenshot never moves the user camera', () => {
  it('leaves the view exactly as the user had it', async () => {
    const view = Object.freeze({ scale: 0.4, x: -120, y: 30 });
    const drawn: unknown[] = [];
    const deps: ShotDeps = { world: () => flows, draw: async (plan) => (drawn.push(plan), 'PNG') };
    const before = JSON.stringify(view);

    const reply = await canvasShotOf(deps, { target: CanvasTarget.Flows, focus: '/about' });

    expect(reply).toEqual({ png: 'PNG', note: null });
    expect(JSON.stringify(view)).toBe(before);
    expect(Object.keys(deps).sort()).toEqual(['draw', 'world']);
    expect(drawn).toHaveLength(1);
  });

  it('answers with a note when the canvas is not on screen', async () => {
    const reply = await canvasShotOf({ world: () => null, draw: async () => 'PNG' }, { target: CanvasTarget.Page });

    expect(reply.png).toBeNull();
    expect(reply.note).toContain('No page is open');
  });
});

describe('shotArrowOf', () => {
  const arrow = { key: 'a#0>a#1', from: { x: 90, y: 950 }, to: { x: 400, y: 950 }, d: 'M 90 950 H 400', heading: { x: 1, y: 0 }, dot: { x: 90, y: 950 }, source: { x: 20, y: 930, w: 70, h: 40 }, target: 'a#1', nav: null, tree: false, links: [] };

  it('joins the two cards by their shot keys and rings the element of an anchored arrow', () => {
    const drawn = shotArrowOf({ ...arrow, anchored: true }, 1);

    expect(drawn.between).toEqual(['flow:a#0', 'flow:a#1']);
    expect(drawn.ring).toEqual(arrow.source);
    expect(drawn.d).toBe(arrow.d);
  });

  it('rings nothing when the arrow starts at the card edge', () => {
    expect(shotArrowOf(arrow, 1).ring).toBeNull();
  });
});
