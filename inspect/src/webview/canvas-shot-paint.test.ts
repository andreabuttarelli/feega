import { describe, expect, it } from 'vitest';
import { CanvasTarget } from '../agents/canvas-shot';
import { canvasShotOf, type ShotWorld } from './canvas-shot-plan';

const frame = (url: string | null) => ({ key: '/::phone', label: '/ phone', route: '/', size: 'phone', x: 0, y: 0, width: 390, height: 844, url });
const world = (url: string | null): ShotWorld => ({ frames: [frame(url)], cards: [], arrows: [], focusedRoute: '/' });
const ask = { target: CanvasTarget.Page, focus: '/::phone', painted: true as const };

describe('canvasShotOf painted', () => {
  it('waits for the frame to paint, then draws', async () => {
    let calls = 0;
    const reply = await canvasShotOf({ world: () => world(++calls > 2 ? 'data:x' : null), draw: async () => 'PNG', pause: async () => undefined }, ask);

    expect(reply.png).toBe('PNG');
  });

  it('says so when the frame never paints', async () => {
    const reply = await canvasShotOf({ world: () => world(null), draw: async () => 'PNG', pause: async () => undefined }, ask);

    expect(reply.png).toBeNull();
    expect(reply.note).toContain('not painted');
  });

  it('draws grey tiles as before when painting is not asked for', async () => {
    const reply = await canvasShotOf({ world: () => world(null), draw: async () => 'PNG', pause: async () => undefined }, { target: CanvasTarget.Page, focus: '/::phone' });

    expect(reply.png).toBe('PNG');
  });

  it('asks for the unpainted frames to be taken from the page itself', async () => {
    const asked: string[][] = [];
    let url: string | null = null;
    const reply = await canvasShotOf({ world: () => world(url), draw: async () => 'PNG', pause: async () => undefined, paint: async (keys) => (asked.push(keys), (url = 'data:x')) && undefined }, ask);

    expect(asked).toEqual([['/::phone']]);
    expect(reply.png).toBe('PNG');
  });
});
