import { afterEach, describe, expect, it } from 'vitest';
import { startBridge, type Bridge } from '../local-bridge/server';
import type { AgentLoop } from './loop-host';

let open: Bridge | null = null;

afterEach(async () => {
  await open?.close();
  open = null;
});

const calls: unknown[] = [];

const loop: AgentLoop = {
  look: async (ask) => (calls.push(['look', ask]), { png: 'p', look: {} }),
  check: async (ask) => (calls.push(['check', ask]), { check: {} }),
  compare: async (ask) => (calls.push(['compare', ask]), { png: 'c', compare: {} })
};

async function get(path: string) {
  open ??= await startBridge({ selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null, loop });
  const reply = await fetch(`http://127.0.0.1:${open.port}${path}`, { headers: { authorization: `Bearer ${open.token}` } });

  return reply.json();
}

describe('bridge routes of the design loop', () => {
  it('/look asks for the route, device and variant', async () => {
    calls.length = 0;

    expect(await get('/look?route=/pricing&device=phone&variant=v1')).toEqual({ png: 'p', look: {} });
    expect(calls).toEqual([['look', { route: '/pricing', device: 'phone', variant: 'v1' }]]);
  });

  it('/look defaults to the home page on desktop', async () => {
    calls.length = 0;

    await get('/look');

    expect(calls).toEqual([['look', { route: '/', device: 'desktop', variant: undefined }]]);
  });

  it('/look refuses a device that does not exist', async () => {
    expect(await get('/look?device=watch')).toEqual({ error: expect.stringContaining('device') });
  });

  it('/check with no route checks them all', async () => {
    calls.length = 0;

    await get('/check');

    expect(calls).toEqual([['check', { route: undefined, device: undefined, variant: undefined }]]);
  });

  it('/check can look at a variant', async () => {
    calls.length = 0;

    await get('/check?route=/&variant=v1');

    expect(calls).toEqual([['check', { route: '/', device: undefined, variant: 'v1' }]]);
  });

  it('/compare needs a variant', async () => {
    expect(await get('/compare?route=/')).toEqual({ error: expect.stringContaining('variant') });
  });

  it('/compare passes the two things to compare', async () => {
    calls.length = 0;

    await get('/compare?route=/about&variant=v2&device=tablet');

    expect(calls).toEqual([['compare', { route: '/about', variant: 'v2', device: 'tablet' }]]);
  });
});
