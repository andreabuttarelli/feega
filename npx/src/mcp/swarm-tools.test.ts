import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Next } from '../../../inspect/src/swarm/mailbox';
import { Screen } from '../../../inspect/src/webview/swarm-scenario';
import { Role, type Turn } from '../../../inspect/src/swarm/types';
import { SWARM_INSTRUCTIONS, swarmTools } from './swarm-tools';
import { Picture } from './tools';

const turn: Turn = { mood: { patience: 40, satisfaction: 50, frustration: 20, confusion: 10 }, persona: { id: 'ada', name: 'Ada', goal: 'sign up', screen: Screen.Desktop, color: '#f60', initial: 'A', start: '/', maxSteps: 6 }, step: 2, stepsLeft: 4, last: 'ok', url: '/', title: 'Home', text: 'Hello', screenshot: 'data:image/png;base64,QUJD', elements: [{ ref: 'e0', text: 'Start free', role: Role.Link, rect: { x: 1, y: 2, w: 3, h: 4 }, href: '/signup' }] };

function rig(answers: Record<string, Record<string, unknown>>) {
  const asked: string[] = [];
  const tools = swarmTools(async (path) => (asked.push(path), answers[path.split('?')[0]]));

  return { asked, tools };
}

describe('feega_swarm_next', () => {
  it('returns the turn with the screenshot as an image and the rest as text', async () => {
    const { tools } = rig({ '/swarm/next': { kind: Next.Turn, turn } });

    const picture = (await tools.feega_swarm_next.run({})) as Picture;

    expect(picture).toBeInstanceOf(Picture);
    expect(picture.png).toBe('QUJD');
    const text = JSON.parse(picture.text!);
    expect(text.persona.goal).toBe('sign up');
    expect(text.elements).toEqual(turn.elements);
    expect(text.stepsLeft).toBe(4);
    expect(text.screenshot).toBeUndefined();
  });

  it('returns the turn as text when the card could not be captured', async () => {
    const { tools } = rig({ '/swarm/next': { kind: Next.Turn, turn: { ...turn, screenshot: null } } });

    expect(await tools.feega_swarm_next.run({})).toMatchObject({ step: 2, screenshot: null });
  });

  it('tells the agent to ask again while no persona needs a decision', async () => {
    const { tools } = rig({ '/swarm/next': { kind: Next.Waiting } });

    expect(await tools.feega_swarm_next.run({})).toMatchObject({ state: Next.Waiting });
  });

  it('says the swarm is finished with the results', async () => {
    const results = [{ persona: 'ada', success: true, summary: 'ok', steps: 3 }];
    const { tools } = rig({ '/swarm/next': { kind: Next.Finished, results } });

    expect(await tools.feega_swarm_next.run({})).toEqual({ state: Next.Finished, results });
  });

  it('tells the agent to ask the user when no test is running', async () => {
    const { tools } = rig({ '/swarm/next': { kind: Next.NoRun } });

    expect(await tools.feega_swarm_next.run({})).toMatchObject({ state: Next.NoRun, note: expect.stringMatching(/Test with agents/) });
  });

  it('carries the loop, the persona and the test data rules in its description', () => {
    const { tools } = rig({});

    expect(tools.feega_swarm_next.description).toContain(SWARM_INSTRUCTIONS);
    expect(SWARM_INSTRUCTIONS).toMatch(/loop/i);
    expect(SWARM_INSTRUCTIONS).toMatch(/test data only/i);
    expect(SWARM_INSTRUCTIONS).toMatch(/note/);
    expect(SWARM_INSTRUCTIONS).toMatch(/stepsLeft/);
  });
});

describe('mood and verdict in the tools', () => {
  it('shows the agent the current mood of the persona', async () => {
    const { tools } = rig({ '/swarm/next': { kind: Next.Turn, turn } });

    const picture = (await tools.feega_swarm_next.run({})) as Picture;

    expect(JSON.parse(picture.text!).mood).toEqual(turn.mood);
  });

  it('tells the agent to update the mood and to close with an honest verdict', () => {
    expect(SWARM_INSTRUCTIONS).toMatch(/mood/);
    expect(SWARM_INSTRUCTIONS).toMatch(/at most 20/);
    expect(SWARM_INSTRUCTIONS).toMatch(/verdict/);
    expect(SWARM_INSTRUCTIONS).toMatch(/Do not invent/);
  });

  it('sends the mood and the verdict with the act', async () => {
    const { tools, asked } = rig({ '/swarm/act': { ok: true } });
    const verdict = { would_buy: 'no', would_sign_up: 'no', need_fit: 2, trust: 3, top_objection: 'Price', what_would_change_my_mind: 'Free plan', quote: 'Too much.', nps: 2 };

    await tools.feega_swarm_act.run({ persona: 'ada', kind: 'done', success: false, summary: 'Left', mood: { frustration: 15, reason: 'No price' }, verdict });

    const action = JSON.parse(new URL(`http://x${asked[0]}`).searchParams.get('action')!);
    expect(action.mood).toEqual({ frustration: 15, reason: 'No price' });
    expect(action.verdict.nps).toBe(2);
  });
});

describe('feega_swarm_act', () => {
  it('sends the action of the persona to the editor', async () => {
    const { tools, asked } = rig({ '/swarm/act': { ok: true } });

    await tools.feega_swarm_act.run({ persona: 'ada', kind: 'type', ref: 'e1', text: 'test@example.com' });

    const url = new URL(`http://x${asked[0]}`);
    expect(url.pathname).toBe('/swarm/act');
    expect(url.searchParams.get('persona')).toBe('ada');
    expect(JSON.parse(url.searchParams.get('action')!)).toEqual({ kind: 'type', ref: 'e1', text: 'test@example.com' });
  });

  it('fails with the reason the editor gave', async () => {
    const { tools } = rig({ '/swarm/act': { ok: false, error: 'No turn is waiting for that persona.' } });

    await expect(tools.feega_swarm_act.run({ persona: 'ada', kind: 'click', ref: 'e1' })).rejects.toThrow('No turn is waiting');
  });
});

describe('swarm tools over the real bridge and mailbox', () => {
  it('hands a turn to the agent and delivers its act to the card', async () => {
    const { startBridge } = await import('../../../inspect/src/host/local-bridge/server');
    const { mailbox } = await import('../../../inspect/src/swarm/mailbox');
    const delivered: unknown[] = [];
    const box = mailbox({ send: (persona, action) => void delivered.push([persona, action]), waitMs: 50 });
    const bridge = await startBridge({ selection: () => null, changes: () => [], screenshot: async () => null, context: async () => null, swarm: { next: box.next, act: box.act } });
    const ask = async (path: string) => (await fetch(`http://127.0.0.1:${bridge.port}${path}`, { headers: { authorization: `Bearer ${bridge.token}` } })).json() as Promise<Record<string, unknown>>;
    const tools = swarmTools(ask);

    try {
      box.begin([turn.persona]);
      expect(await tools.feega_swarm_next.run({})).toMatchObject({ state: Next.Waiting });
      box.offer(turn);
      const picture = (await tools.feega_swarm_next.run({})) as Picture;
      expect(JSON.parse(picture.text!).persona.id).toBe('ada');
      await tools.feega_swarm_act.run({ persona: 'ada', kind: 'click', ref: 'e0' });
      await expect(tools.feega_swarm_act.run({ persona: 'ada', kind: 'click', ref: 'e0' })).rejects.toThrow();
      expect(delivered).toEqual([['ada', { kind: 'click', ref: 'e0' }]]);
    } finally {
      await bridge.close();
    }
  });
});

describe('start, stop and report', () => {
  it('starts a run with the personas and the pilot through the bridge', async () => {
    const { tools, asked } = rig({ '/swarm/start': { ok: true } });

    const personas = [{ name: 'Mia', goal: 'Find the price', device: 'phone', start: '/pricing' }];
    const reply = await tools.feega_swarm_start.run({ personas, pilot: 'agent' });

    expect(reply).toMatchObject({ ok: true });
    expect(asked[0]).toBe(`/swarm/start?pilot=agent&personas=${encodeURIComponent(JSON.stringify(personas))}`);
  });

  it('fails with the reason when the editor refuses', async () => {
    const { tools } = rig({ '/swarm/start': { ok: false, error: 'Open Flows first' } });

    await expect(tools.feega_swarm_start.run({ personas: [{ goal: 'x' }] })).rejects.toThrow('Open Flows first');
  });

  it('stops the run', async () => {
    const { tools, asked } = rig({ '/swarm/stop': { ok: true } });

    expect(await tools.feega_swarm_stop.run({})).toMatchObject({ ok: true });
    expect(asked).toEqual(['/swarm/stop']);
  });

  it('returns the markdown report', async () => {
    const { tools } = rig({ '/swarm/report': { ok: true, report: '# UX test' } });

    expect(await tools.feega_swarm_report.run({})).toEqual({ report: '# UX test' });
  });
});

describe('feega_swarm_start with saved personas', () => {
  const miaFile = '---\nname: "Mia"\nrole: "Designer"\ncompany_type: "Agency"\ngoals: "Find the price"\nfrustrations: "Hidden fees"\ndevice: phone\npatience: 1\ntech_savvy: 5\nprice_sensitivity: 5\nwould_pay: "20 a month"\n---\n';

  function withPersonas() {
    const root = mkdtempSync(join(tmpdir(), 'swarm-personas-'));
    mkdirSync(join(root, '.feega/personas'), { recursive: true });
    writeFileSync(join(root, '.feega/personas/mia.md'), miaFile);
    const asked: string[] = [];
    const tools = swarmTools(async (path) => (asked.push(path), { ok: true }), root);

    return { asked, tools };
  }

  const sent = (asked: string[]) => JSON.parse(new URL(asked[0], 'http://x').searchParams.get('personas')!);

  it('runs the swarm with the saved persona: name, goal, device, starting mood and brief', async () => {
    const { asked, tools } = withPersonas();

    await tools.feega_swarm_start.run({ slugs: ['mia'] });

    const [mia] = sent(asked);
    expect(mia).toMatchObject({ name: 'Mia', goal: 'Find the price', device: 'phone' });
    expect(mia.mood.patience).toBeLessThan(40);
    expect(mia.brief).toContain('Hidden fees');
  });

  it('adds the saved personas to the goals given', async () => {
    const { asked, tools } = withPersonas();

    await tools.feega_swarm_start.run({ slugs: ['mia'], personas: [{ goal: 'Sign up' }] });

    expect(sent(asked).map((p: { goal: string }) => p.goal)).toEqual(['Find the price', 'Sign up']);
  });

  it('refuses a slug that is not saved and names the saved ones', async () => {
    const { tools } = withPersonas();

    await expect(tools.feega_swarm_start.run({ slugs: ['zed'] })).rejects.toThrow(/mia/);
  });

  it('refuses a start with neither goals nor slugs', async () => {
    const { tools } = withPersonas();

    await expect(tools.feega_swarm_start.run({})).rejects.toThrow(/goal/);
  });
});
