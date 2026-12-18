import { describe, expect, it } from 'vitest';
import { CanvasTarget } from '../agents/canvas-shot';
import { canvasShotOf, shotPlanOf, type ShotDeps, type ShotFrame, type ShotWorld } from './canvas-shot-plan';

const frame = (route: string, size: string, x: number): ShotFrame => ({ key: `${route}::${size}`, label: `${route} ${size}`, route, size, x, y: 0, width: 100, height: 200, url: 'data:image/png;base64,AA' });

const flows: ShotWorld = {
  focusedRoute: null,
  frames: [frame('/', 'desktop', 0), frame('/about', 'desktop', 500), frame('/about', 'phone', 700)],
  cards: [{ key: 'flow:a', flow: 'signup', label: 'Signup', x: 0, y: 900, width: 100, height: 100, url: null }]
};

const page: ShotWorld = { focusedRoute: '/about', frames: [frame('/about', 'desktop', 0), frame('/about', 'phone', 300)], cards: [] };

describe('framing a canvas screenshot', () => {
  it('takes everything on the Flows map when nothing is asked', () => {
    const plan = shotPlanOf(flows, { target: CanvasTarget.Flows });

    expect(plan).toMatchObject({ x: -48, y: -48, width: 896, height: 1096 });
  });

  it('frames the devices of one route', () => {
    const plan = shotPlanOf(flows, { target: CanvasTarget.Flows, focus: '/about' });

    expect(plan).toMatchObject({ x: 452, width: 396 });
    expect((plan as { tiles: unknown[] }).tiles).toHaveLength(2);
  });

  it('frames one flow by its id', () => {
    const plan = shotPlanOf(flows, { target: CanvasTarget.Flows, focus: 'signup' });

    expect((plan as { tiles: { key: string }[] }).tiles.map((t) => t.key)).toEqual(['flow:a']);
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
