import { PICTURE_DATA } from './test-picture';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadFlows, saveFlow } from './flow-files';
import { parseAgentFlow, replayVia, saveForAgent, type ReplayReport } from './flow-agent';

const PNG = PICTURE_DATA;
const raw = { name: 'Sign up', start: '/', steps: [{ url: '/', kind: 'click', label: "Click 'Go'" }, { url: '/next', kind: 'navigate', label: 'Go to /next' }] };

let root = '';
const fresh = async () => (root = await mkdtemp(join(tmpdir(), 'flow-agent-')));
afterEach(() => rm(root, { recursive: true, force: true }));

const capturing = (failAt?: number): ((slug: string) => Promise<ReplayReport>) => async () => {
  const [{ flow }] = await loadFlows(root);
  const taken = flow.steps.slice(0, failAt);
  await saveFlow(root, flow, taken.map((step) => ({ path: step.image, data: PNG })));

  return { failure: failAt === undefined ? null : { index: failAt, reason: 'Element not found' }, error: null };
};

const deps = (replay: (slug: string) => Promise<ReplayReport>) => ({ root: () => root, replay, show: vi.fn(async () => undefined), settleMs: 0 });

describe('parseAgentFlow', () => {
  it('builds a flow with a slug, a default viewport and a picture path for every step', () => {
    const flow = parseAgentFlow(raw);

    expect(flow).toMatchObject({ slug: 'sign-up', viewport: { w: 1280, h: 800 } });
    expect((flow as { steps: { image: string }[] }).steps.map((step) => step.image)).toEqual(['sign-up/01.webp', 'sign-up/02.webp']);
  });

  it('says what is wrong with a flow that has no steps', () => {
    expect(parseAgentFlow({ name: 'Empty', start: '/', steps: [] })).toBe('A flow needs at least one step.');
  });

  it('says what is wrong with a step of an unknown kind', () => {
    expect(parseAgentFlow({ ...raw, steps: [{ url: '/', kind: 'hover', label: 'x' }] })).toMatch(/step 1/i);
  });

  it('preserves audience and findings when provided', () => {
    const findings = [{ step: 0, kind: 'ambiguous-target', message: 'Two Go buttons match', selector: 'button' }];
    const flow = parseAgentFlow({ ...raw, audience: 'agent', findings });

    expect(flow).toMatchObject({ audience: 'agent', findings });
  });

  it('defaults audience to human when omitted', () => {
    const flow = parseAgentFlow(raw);

    expect(flow).toMatchObject({ audience: 'human' });
  });

  it('rejects invalid audience without blaming step 1', () => {
    const result = parseAgentFlow({ ...raw, audience: 'robot' });

    expect(typeof result).toBe('string');
    expect(result).not.toMatch(/step 1/i);
  });

  it('rejects invalid findings without blaming step 1', () => {
    const result = parseAgentFlow({ ...raw, findings: [{ step: 0, kind: 'bad', message: 'x' }] });

    expect(typeof result).toBe('string');
    expect(result).not.toMatch(/step 1/i);
  });
});

describe('replayVia', () => {
  it('reads the report the view answers with', async () => {
    const report = { failure: { index: 1, reason: 'Element not found' }, error: null };

    expect(await replayVia(async () => ({ text: JSON.stringify(report) }))('a')).toEqual(report);
  });

  it('says the panel is closed when the view does not answer', async () => {
    expect(await replayVia(async () => null)('a')).toEqual({ failure: null, error: 'The Feega panel did not answer. Open the Feega panel and wait for the page to load.' });
  });

  it('says the replay failed when the view answers without a report', async () => {
    expect(await replayVia(async () => ({ text: null }))('a')).toEqual({ failure: null, error: 'Feega could not replay the flow. Open the Flows map and try again.' });
  });
});

describe('saveForAgent', () => {
  it('saves the flow, replays it and ends with a picture on every step', async () => {
    await fresh();

    const saved = await saveForAgent(deps(capturing()), raw);

    expect(saved).toEqual({ ok: true, slug: 'sign-up', pictures: 2 });
    const [loaded] = await loadFlows(root);
    expect(Object.keys(loaded.images)).toEqual(['sign-up/01.webp', 'sign-up/02.webp']);
  });

  it('shows the flow on the map while its pictures are still being taken', async () => {
    await fresh();
    let release: (report: ReplayReport) => void = () => undefined;
    const waiting = new Promise<ReplayReport>((resolve) => (release = resolve));
    const shownWith: string[][] = [];
    const watched = { ...deps(() => waiting), show: async () => void shownWith.push((await loadFlows(root)).map((one) => one.flow.slug)) };

    const saving = saveForAgent(watched, raw);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(shownWith).toEqual([['sign-up']]);
    release({ failure: null, error: null });
    await saving;
  });

  it('shows a flow again with every step the agent adds to it', async () => {
    await fresh();
    const shownWith: number[][] = [];
    const watched = { ...deps(capturing()), show: async () => void shownWith.push((await loadFlows(root)).map((one) => one.flow.steps.length)) };

    await saveForAgent(watched, { ...raw, steps: raw.steps.slice(0, 1) });
    await saveForAgent(watched, raw);

    expect(shownWith).toEqual([[1], [2]]);
  });

  it('names the step that failed so the agent can fix it', async () => {
    await fresh();

    const saved = await saveForAgent(deps(capturing(1)), raw);

    expect(saved).toEqual({ ok: false, error: 'Step 2 (Go to /next) failed: Element not found. Fix that step and save the flow again.' });
  });

  it('names the first step left without a picture when the replay claims success', async () => {
    await fresh();
    const silent = async (): Promise<ReplayReport> => ({ failure: null, error: null });

    const saved = await saveForAgent(deps(silent), raw);

    expect(saved).toEqual({ ok: false, error: "Step 1 (Click 'Go') has no valid picture. Fix that step and save the flow again." });
  });

  it('reports why the view could not replay', async () => {
    await fresh();

    const saved = await saveForAgent(deps(async () => ({ failure: null, error: 'Feega is not open.' })), raw);

    expect(saved).toEqual({ ok: false, error: 'Feega is not open.' });
  });

  it('refuses an invalid flow without writing anything', async () => {
    await fresh();

    const saved = await saveForAgent(deps(capturing()), { name: 'Empty', start: '/', steps: [] });

    expect(saved).toEqual({ ok: false, error: 'A flow needs at least one step.' });
    expect(await loadFlows(root)).toEqual([]);
  });

  it('parses headless tool and api steps without url or image', () => {
    const headlessRaw = {
      name: 'Tool flow',
      start: '',
      audience: 'agent',
      steps: [
        { kind: 'tool', label: 'Save flow', endpoint: 'feega_flow_save', detail: 'Stores the flow definition' },
        { kind: 'api', label: 'Sync billing', endpoint: 'POST /api/billing/sync', detail: 'Refreshes seat count' }
      ]
    };

    const parsed = parseAgentFlow(headlessRaw);

    expect(typeof parsed).toBe('object');
    if (typeof parsed !== 'string') {
      expect(parsed.steps[0]).toMatchObject({ kind: 'tool', url: '', image: '', endpoint: 'feega_flow_save', detail: 'Stores the flow definition' });
      expect(parsed.steps[1]).toMatchObject({ kind: 'api', url: '', image: '', endpoint: 'POST /api/billing/sync', detail: 'Refreshes seat count' });
    }
  });

  it('skips replay and picture checks for all-headless flows', async () => {
    await fresh();
    const replay = vi.fn(async (): Promise<ReplayReport> => ({ failure: null, error: 'should not be called' }));
    const headlessRaw = {
      name: 'API check',
      start: '/api',
      audience: 'agent',
      steps: [
        { kind: 'tool', label: 'Fetch token', endpoint: 'auth_token' },
        { kind: 'api', label: 'Read profile', endpoint: 'GET /api/v1/me' }
      ]
    };

    const saved = await saveForAgent(deps(replay), headlessRaw);

    expect(replay).not.toHaveBeenCalled();
    expect(saved).toEqual({ ok: true, slug: 'api-check', pictures: 0 });
  });

  it('skips picture wait for headless steps inside a mixed flow', async () => {
    await fresh();
    const mixedRaw = {
      name: 'Mixed flow',
      start: '/',
      audience: 'agent',
      steps: [
        { url: '/', kind: 'click', label: "Click 'Go'" },
        { kind: 'api', label: 'Call hook', endpoint: 'POST /api/hook' }
      ]
    };
    const captureOnlyUi = async () => {
      const [{ flow }] = await loadFlows(root);
      await saveFlow(root, flow, [{ path: flow.steps[0].image, data: PNG }]);

      return { failure: null, error: null };
    };

    const saved = await saveForAgent(deps(captureOnlyUi), mixedRaw);

    expect(saved).toEqual({ ok: true, slug: 'mixed-flow', pictures: 1 });
  });
});
