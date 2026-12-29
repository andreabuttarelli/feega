import { describe, expect, it } from 'vitest';
import { openFeegaRun } from './feega-run';

const adapter = async () => ({ command: 'agent', args: [], env: { KEEP: '1' } });

describe('the agent of an automatic run', () => {
  it('works on Feega credits only, and every request names the run', async () => {
    const sent: Headers[] = [];
    const send = (async (_url: string, init: RequestInit) => (sent.push(new Headers(init.headers)), Response.json({}))) as unknown as typeof fetch;

    const run = await openFeegaRun({ runId: 'r1', adapter, gateway: async () => ({ url: 'https://oh.test/api/v1/ai', token: 'machine' }), send });
    const { env = {} } = run.launch;
    await fetch(`${env.ANTHROPIC_BASE_URL}/v1/messages`, { method: 'POST', headers: { authorization: `Bearer ${env.ANTHROPIC_AUTH_TOKEN}` }, body: '{}' });
    run.close();

    expect(env).toMatchObject({ KEEP: '1', ANTHROPIC_MODEL: 'claude-sonnet-5-6' });
    expect([sent[0].get('authorization'), sent[0].get('x-feega-run')]).toEqual(['Bearer machine', 'r1']);
  });

  it.each([undefined, async () => null])('does not start without Feega credits', async (gateway) => {
    await expect(openFeegaRun({ runId: 'r1', adapter, gateway })).rejects.toThrow('Feega credits');
  });
});
