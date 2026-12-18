import { afterEach, describe, expect, it } from 'vitest';
import { CanvasTarget, type CanvasShotAsk } from '../../agents/canvas-shot';
import { startBridge, type Bridge } from './server';

let open: Bridge | null = null;

afterEach(async () => {
  await open?.close();
  open = null;
});

async function rig() {
  const asked: CanvasShotAsk[] = [];
  open = await startBridge({ selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null, canvasShot: async (ask) => (asked.push(ask), { png: 'PNG', note: null }) });
  const { port, token } = open;
  const get = async (query: string) => (await (await fetch(`http://127.0.0.1:${port}/canvas-shot?${query}`, { headers: { authorization: `Bearer ${token}` } })).json()) as Record<string, unknown>;

  return { asked, get };
}

describe('/canvas-shot', () => {
  it('hands the framing to the panel and returns its picture', async () => {
    const { asked, get } = await rig();

    expect(await get('target=flows&focus=%2Fabout')).toEqual({ png: 'PNG', note: null });
    expect(asked).toEqual([{ target: CanvasTarget.Flows, focus: '/about' }]);
  });

  it('says so when the target is not a canvas', async () => {
    const { asked, get } = await rig();

    expect(await get('target=x')).toMatchObject({ png: null });
    expect(asked).toEqual([]);
  });
});
