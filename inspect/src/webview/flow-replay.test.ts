import { describe, expect, it } from 'vitest';
import { Reveal, StepKind, insertedFlow, type Flow } from '../host/flow-record';
import { NO_EXTERNAL_BROWSER, ReplayKind, replayFlow, type ExternalPicture, type ReplayDriver } from './flow-replay';
import { Fault } from './flow-status';

const step = (n: number, kind = StepKind.Click, src: string | null = `a.svelte:${n}:1`) => ({ url: `/s${n}`, kind, label: `Step ${n}`, src, box: null, image: `f/0${n}.webp` });
const flow = (): Flow => ({ name: 'F', slug: 'f', start: '/', viewport: { w: 1, h: 1 }, steps: [step(1), step(2), step(3, StepKind.Navigate, null)] });

function driver(failing: string[] = [], landing: Record<string, string> = {}): ReplayDriver & { log: string[] } {
  const log: string[] = [];

  return {
    log,
    open: async (url) => void log.push(`open ${url}`),
    act: async (s) => (log.push(`act ${s.src}`), { ok: !failing.includes(s.src ?? ''), url: landing[s.src ?? ''] }),
    shot: async () => `shot${log.length}`
  };
}

describe('replayFlow on a step that starts on another page', () => {
  const at = (url: string, kind: StepKind, n: number) => ({ ...step(n, kind, kind === StepKind.Open ? null : undefined), url });
  const journey = (): Flow => ({ name: 'J', slug: 'j', start: '/', viewport: { w: 1, h: 1 }, steps: [at('/', StepKind.Click, 1), at('/a', StepKind.Open, 2), at('/b', StepKind.Click, 3)] });

  it('opens the page the step starts on, since the last step left the visitor elsewhere', async () => {
    const d = driver([], { 'a.svelte:1:1': '/a' });

    const replayed = await replayFlow(journey(), d);

    expect(d.log).toEqual(['open /', 'act a.svelte:1:1', 'open /b', 'act a.svelte:3:1']);
    expect(replayed.failure).toBeNull();
  });

  it('does not reopen a page it is already on, whatever the query says', async () => {
    const d = driver([], { 'a.svelte:1:1': '/a?from=home' });

    await replayFlow(journey(), d);

    expect(d.log).not.toContain('open /a');
  });

  const LOGIN = 'https://oh.feega.app/login';
  const away = (): Flow => ({ ...journey(), steps: [at('/', StepKind.Click, 1), at(LOGIN, StepKind.Navigate, 2)] });
  const withBrowser = (answer: ExternalPicture): ReplayDriver & { log: string[] } => {
    const d = driver([], { 'a.svelte:1:1': LOGIN });

    return { ...d, external: async (url) => (d.log.push(`external ${url}`), answer) };
  };

  it('says a step on another site cannot be pictured when no browser is there, and keeps the pictures before it', async () => {
    const d = driver([], { 'a.svelte:1:1': LOGIN });

    const replayed = await replayFlow(away(), d);

    expect(Object.keys(replayed.images)).toEqual(['0']);
    expect(replayed.failure).toEqual({ index: 1, fault: Fault.External, got: LOGIN, detail: NO_EXTERNAL_BROWSER });
    expect(d.log).toEqual(['open /', 'act a.svelte:1:1']);
  });

  it('pictures a step on another site through the driver, and says which step it was', async () => {
    const d = withBrowser({ png: 'login-shot' });

    const replayed = await replayFlow(away(), d);

    expect(replayed.images).toEqual({ 0: 'shot1', 1: 'login-shot' });
    expect(replayed.external).toEqual([1]);
    expect(replayed.failure).toBeNull();
    expect(d.log).toEqual(['open /', 'act a.svelte:1:1', `external ${LOGIN}`]);
  });

  it('does not click inside the other site', async () => {
    const d = withBrowser({ png: 'login-shot' });
    const flowAway: Flow = { ...away(), steps: [...away().steps, at('/b', StepKind.Click, 3)] };
    flowAway.steps[1] = at(LOGIN, StepKind.Click, 2);

    await replayFlow(flowAway, d);

    expect(d.log).not.toContain('act a.svelte:2:1');
  });

  it('goes on with the next step when the flow comes back to the app', async () => {
    const d = withBrowser({ png: 'login-shot' });
    const back: Flow = { ...away(), steps: [at('/', StepKind.Click, 1), at(LOGIN, StepKind.Navigate, 2), at('/b', StepKind.Click, 3)] };

    const replayed = await replayFlow(back, d);

    expect(d.log).toEqual(['open /', 'act a.svelte:1:1', `external ${LOGIN}`, 'open /b', 'act a.svelte:3:1']);
    expect(Object.keys(replayed.images)).toEqual(['0', '1', '2', '3']);
    expect(replayed.failure).toBeNull();
  });

  it('breaks at a step on another site when the browser says why it failed', async () => {
    const d = withBrowser({ error: 'Timeout 5000ms exceeded' });

    const replayed = await replayFlow(away(), d);

    expect(replayed.failure).toEqual({ index: 1, fault: Fault.External, got: LOGIN, detail: 'Timeout 5000ms exceeded' });
  });
});

describe('replayFlow up to one step', () => {
  it('takes the picture of that step, looks up its element and goes no further', async () => {
    const d = driver();

    const replayed = await replayFlow(flow(), d, 1);

    expect(Object.keys(replayed.images)).toEqual(['0', '1']);
    expect(d.log).toEqual(['open /', 'act a.svelte:1:1', 'act a.svelte:2:1']);
    expect(replayed.failure).toBeNull();
  });
});

describe('replayFlow', () => {
  it('hands the repeated-element index to the page when it acts', async () => {
    const seen: unknown[] = [];
    const d: ReplayDriver = { open: async () => undefined, act: async (a) => (seen.push(a), { ok: true }), shot: async () => 'x' };
    const f = flow();
    f.steps[0] = { ...f.steps[0], nth: 3 };

    await replayFlow(f, d);

    expect(seen[0]).toMatchObject({ nth: 3 });
  });

  it('does not act on a step that only marks the page the visitor arrived on', async () => {
    const d = driver();
    const f = flow();
    f.steps[1] = step(2, StepKind.Open, 'page.svelte');

    const result = await replayFlow(f, d);

    expect(d.log).not.toContain('act page.svelte');
    expect(result.failure).toBeNull();
  });

  it('names the element after its label when the step has no name', async () => {
    const seen: unknown[] = [];
    const d: ReplayDriver = { open: async () => undefined, act: async (a) => (seen.push(a), { ok: true }), shot: async () => 'x' };
    const f = flow();
    f.steps[0] = { ...f.steps[0], label: "Click 'see pricing \u2192'", src: 'a.svelte' };

    await replayFlow(f, d);

    expect(seen[0]).toMatchObject({ name: 'see pricing \u2192' });
  });

  it('drops the ellipsis the recorder adds to a long label', async () => {
    const seen: unknown[] = [];
    const d: ReplayDriver = { open: async () => undefined, act: async (a) => (seen.push(a), { ok: true }), shot: async () => 'x' };
    const f = flow();
    f.steps[0] = { ...f.steps[0], label: "Click 'fix these right in your code\u2026'", src: 'a.svelte' };

    await replayFlow(f, d);

    expect(seen[0]).toMatchObject({ name: 'fix these right in your code' });
  });

  it('reports a start page that sends the visitor to the login page', async () => {
    const d: ReplayDriver = { open: async () => '/login', act: async () => ({ ok: true }), shot: async () => 'x' };

    const result = await replayFlow(flow(), d);

    expect(result.failure).toEqual({ index: 0, fault: Fault.WrongRoute, expected: '/', got: '/login' });
  });

  it('does not mind landing on the login page when the flow starts there', async () => {
    const d: ReplayDriver = { open: async () => '/login', act: async () => ({ ok: true }), shot: async () => 'x' };
    const f = { ...flow(), start: '/login' };

    const result = await replayFlow(f, d);

    expect(result.failure).toBeNull();
  });

  it('tells the driver which page the recording saw next', async () => {
    const seen: (string | undefined)[] = [];
    const d: ReplayDriver = { open: async () => undefined, act: async (step) => (seen.push(step.until), { ok: true, url: step.until }), shot: async () => 'x' };

    await replayFlow(flow(), d);

    expect(seen).toEqual(['/s2', '/s3']);
  });

  it('accepts a page that arrives later than the recorded picture of the step', async () => {
    const d = driver([], { 'a.svelte:1:1': '/s3' });

    const result = await replayFlow(flow(), d);

    expect(result.failure).toBeNull();
  });

  it('opens the start, takes a picture of each screen and does each action between them', async () => {
    const d = driver();

    const result = await replayFlow(flow(), d);

    expect(d.log).toEqual(['open /', 'act a.svelte:1:1', 'act a.svelte:2:1']);
    expect(result.images).toEqual({ 0: 'shot1', 1: 'shot2', 2: 'shot3' });
    expect(result.failure).toBeNull();
  });

  it('marks the step whose element was not found and stops there', async () => {
    const d = driver(['a.svelte:1:1']);

    const result = await replayFlow(flow(), d);

    expect(result.failure).toEqual({ index: 0, fault: Fault.NotFound });
    expect(Object.keys(result.images)).toEqual(['0']);
    expect(d.log).toEqual(['open /', 'act a.svelte:1:1']);
  });

  it('marks a step as failed when its screen cannot be drawn', async () => {
    const d = { ...driver(), shot: async () => null };

    expect((await replayFlow(flow(), d)).failure).toEqual({ index: 0, fault: Fault.Error });
  });

  it('keeps the reason a step failed with', async () => {
    const d = { ...driver(), act: async () => ({ ok: false, error: "Form not sent: 'Email' is invalid" }) };

    expect((await replayFlow(flow(), d)).failure).toEqual({ index: 0, fault: Fault.Error, detail: "Form not sent: 'Email' is invalid" });
  });

  it('marks the step whose action opened another page than the recorded one', async () => {
    const d = driver([], { 'a.svelte:1:1': '/elsewhere' });

    const result = await replayFlow(flow(), d);

    expect(result.failure).toEqual({ index: 0, fault: Fault.WrongRoute, expected: '/s2', got: '/elsewhere' });
    expect(d.log).toEqual(['open /', 'act a.svelte:1:1']);
  });

  it('compares the page without its query or hash', async () => {
    const d = driver([], { 'a.svelte:1:1': '/s2?tab=1', 'a.svelte:2:1': '/s3#top' });

    expect((await replayFlow(flow(), d)).failure).toBeNull();
  });

  it('does not judge the route when the page did not say where it went', async () => {
    expect((await replayFlow(flow(), driver())).failure).toBeNull();
  });
});

describe('replayFlow across the projects of a workspace', () => {
  const at = (url: string, kind: StepKind, n: number) => ({ ...step(n, kind), url });
  const LOGIN = 'https://app.example/login';
  const DASHBOARD = 'https://app.example/dashboard';
  const hosted = (url: string) => (url.startsWith('https://app.example') ? `/@app.example${new URL(url).pathname}` : null);
  const journey = (): Flow => ({ name: 'Pro', slug: 'pro', start: '/pricing', viewport: { w: 1, h: 1 }, steps: [at('/pricing', StepKind.Click, 1), at(LOGIN, StepKind.Click, 2), at(DASHBOARD, StepKind.Navigate, 3)] });
  const landing = { 'a.svelte:1:1': '/@app.example/login', 'a.svelte:2:1': '/@app.example/dashboard' };

  it('drives a step on a hosted origin with the bridge, never with the external browser', async () => {
    const d = { ...driver([], landing), external: async (url: string) => ({ error: `external ${url}` }) };

    const replayed = await replayFlow(journey(), d, undefined, hosted);

    expect(replayed.failure).toBeNull();
    expect(Object.keys(replayed.images)).toEqual(['0', '1', '2']);
    expect(replayed.external).toEqual([]);
    expect(d.log).toEqual(['open /pricing', 'act a.svelte:1:1', 'act a.svelte:2:1']);
  });

  it('does not call it a wrong route when the click lands on the hosted page it was recorded on', async () => {
    const replayed = await replayFlow(journey(), driver([], landing), undefined, hosted);

    expect(replayed.failure).toBeNull();
  });

  it('still pictures a site no project stands for with the external browser', async () => {
    const d = { ...driver([], { 'a.svelte:1:1': 'https://stripe.com/pay' }), external: async () => ({ png: 'stripe' }) };
    const flow: Flow = { ...journey(), steps: [at('/pricing', StepKind.Click, 1), at('https://stripe.com/pay', StepKind.Navigate, 2)] };

    const replayed = await replayFlow(flow, d, undefined, hosted);

    expect(replayed.external).toEqual([1]);
  });
});

describe('replayFlow and element boxes', () => {
  const wide = (): Flow => ({ ...flow(), viewport: { w: 1000, h: 500 } });
  const hitting = (hits: Record<string, { x: number; y: number; w: number; h: number }>): ReplayDriver => ({ ...driver(), act: async (s) => ({ ok: true, hit: hits[s.src ?? ''] }) });

  it('keeps where each acted element stood on the picture taken just before the act, as a fraction of the viewport', async () => {
    const replayed = await replayFlow(wide(), hitting({ 'a.svelte:1:1': { x: 100, y: 50, w: 200, h: 25 }, 'a.svelte:2:1': { x: 500, y: 250, w: 100, h: 50 } }));

    expect(replayed.boxes).toEqual({ 0: { x: 0.1, y: 0.1, w: 0.2, h: 0.05 }, 1: { x: 0.5, y: 0.5, w: 0.1, h: 0.1 } });
  });

  it('says which acted elements the page did not locate', async () => {
    const replayed = await replayFlow(wide(), driver());

    expect(replayed.boxes).toEqual({ 0: null, 1: null });
  });
});

describe('replayFlow and the steps that bring an element into view', () => {
  const stepOf = (n: number, kind: StepKind, extra: object = {}) => ({ ...step(n, kind), ...extra });
  const scrolling = (): Flow => ({ name: 'S', slug: 's', start: '/', viewport: { w: 1000, h: 500 }, steps: [stepOf(1, StepKind.Scroll, { src: null, scroll: 900 }), stepOf(2, StepKind.Click), stepOf(3, StepKind.Navigate, { src: null })] });

  it('scrolls the page to the saved offset, so the next picture shows the element', async () => {
    const acted: { kind: StepKind; scroll?: number }[] = [];
    const d: ReplayDriver = { ...driver(), act: async (s) => (acted.push({ kind: s.kind, scroll: s.scroll }), { ok: true }) };

    await replayFlow(scrolling(), d);

    expect(acted).toEqual([{ kind: StepKind.Scroll, scroll: 900 }, { kind: StepKind.Click, scroll: undefined }]);
  });

  it('acts on an Open step that points at a control, and passes over one that only names a page', async () => {
    const control = { ...flow(), steps: [stepOf(1, StepKind.Open, { src: 'nav.svelte:1:1', name: 'Menu' }), stepOf(2, StepKind.Open, { src: null }), stepOf(3, StepKind.Navigate, { src: null })] };
    const d = driver();

    await replayFlow(control, d);

    expect(d.log.filter((line) => line.startsWith('act'))).toEqual(['act nav.svelte:1:1']);
  });

  const peeking = (looks: Record<string, object>): ReplayDriver & { log: string[] } => {
    const d = driver();
    const left = { ...looks };
    const look = (key: string) => {
      const found = left[key] ?? {};
      delete left[key];

      return found;
    };

    return { ...d, act: async (s) => (d.log.push(`${s.kind} ${s.src ?? s.name ?? ''}`), s.kind === ReplayKind.Peek ? { ok: true, ...look(s.src ?? '') } : { ok: true, hit: { x: 10, y: 20, w: 30, h: 40 } }) };
  };

  it('adds the menu a hidden target needs as its own step, with its own picture and box', async () => {
    const d = peeking({ 'a.svelte:2:1': { toggle: { src: 'nav.svelte:3:1', name: 'Menu', hit: { x: 900, y: 10, w: 50, h: 30 } } } });
    const flowOf = (): Flow => ({ name: 'M', slug: 'm', start: '/', viewport: { w: 1000, h: 500 }, steps: [stepOf(1, StepKind.Click), stepOf(2, StepKind.Click), stepOf(3, StepKind.Navigate, { src: null })] });

    const replayed = await replayFlow(flowOf(), d, undefined, undefined, Reveal.Step);

    expect(replayed.inserted).toEqual([{ index: 1, step: expect.objectContaining({ kind: StepKind.Open, src: 'nav.svelte:3:1', name: 'Menu', label: "Open 'Menu'", box: { x: 0.9, y: 0.02, w: 0.05, h: 0.06 } }) }]);
    expect(Object.keys(replayed.images)).toEqual(['0', '1', '2', '3']);
    expect(d.log).toContain('open nav.svelte:3:1');
  });

  it('adds a scroll step when the target lies below what the picture shows', async () => {
    const d = peeking({ 'a.svelte:1:1': { scrollY: 0, hit: { x: 10, y: 900, w: 30, h: 40 } } });
    const flowOf = (): Flow => ({ name: 'B', slug: 'b', start: '/', viewport: { w: 1000, h: 500 }, steps: [stepOf(1, StepKind.Click), stepOf(2, StepKind.Navigate, { src: null })] });

    const replayed = await replayFlow(flowOf(), d, undefined, undefined, Reveal.Step);

    expect(replayed.inserted).toEqual([{ index: 0, step: expect.objectContaining({ kind: StepKind.Scroll, scroll: 775, label: expect.stringContaining('Scroll to') }) }]);
  });

  it('leaves a hidden target to the page when told not to add steps, and does not even look', async () => {
    const d = peeking({ 'a.svelte:2:1': { toggle: { src: 'nav.svelte:3:1', name: 'Menu' } } });

    const replayed = await replayFlow(flow(), d);

    expect(replayed.inserted ?? []).toEqual([]);
    expect(d.log.some((line) => line.startsWith('peek'))).toBe(false);
  });

  it('keeps the box a peek saw when the click leaves the page before it can answer', async () => {
    const d = peeking({ 'a.svelte:1:1': { hit: { x: 100, y: 50, w: 200, h: 25 } } });
    const leaving: ReplayDriver = { ...d, act: async (s) => (s.kind === ReplayKind.Peek ? d.act(s) : { ok: true, url: '/s2' }) };
    const flowOf = (): Flow => ({ name: 'L', slug: 'l', start: '/', viewport: { w: 1000, h: 500 }, steps: [stepOf(1, StepKind.Click), stepOf(2, StepKind.Navigate, { src: null })] });

    const replayed = await replayFlow(flowOf(), leaving, undefined, undefined, Reveal.Step);

    expect(replayed.boxes).toEqual({ 0: { x: 0.1, y: 0.1, w: 0.2, h: 0.05 } });
  });
});

describe('replayFlow handing over each picture as it is taken', () => {
  it('tells which step a picture belongs to before the replay ends', async () => {
    const d = driver();
    const heard: string[] = [];

    await replayFlow(flow(), d, undefined, undefined, Reveal.Step, (index, png) => heard.push(`${index}:${png}:${d.log.length}`));

    expect(heard.map((h) => h.split(':')[0])).toEqual(['0', '1', '2']);
    expect(Number(heard[0].split(':')[2])).toBeLessThan(d.log.length);
  });
});

describe('replayFlow on a flow that ends with an action', () => {
  const ending = (): Flow => ({ name: 'E', slug: 'e', start: '/', viewport: { w: 1000, h: 500 }, steps: [{ ...step(1), url: '/' }] });

  it('keeps the picture of what appeared as a last step, once however often it is replayed', async () => {
    const first = await replayFlow(ending(), driver());
    const saved = insertedFlow(ending(), first.inserted!);
    const second = await replayFlow(saved, driver());

    expect(saved.steps.map((one) => one.kind)).toEqual([StepKind.Click, StepKind.Navigate]);
    expect(first.images[1]).toBeDefined();
    expect(second.inserted).toEqual([]);
  });

  it('adds none when only one step was asked for', async () => {
    expect((await replayFlow(ending(), driver(), 0)).inserted).toEqual([]);
  });
});

describe('a gesture read from reactive state', () => {
  it('reaches the page as plain data a message can carry', async () => {
    const held = new Proxy({ type: 'key' as const, keys: new Proxy(['Escape'], {}) }, {});
    const sent: unknown[] = [];
    const taking = driver();

    await replayFlow({ ...flow(), steps: [{ ...step(1), gesture: held }] }, { ...taking, act: async (action) => (sent.push(structuredClone(action)), { ok: true }) });

    expect(sent).toMatchObject([{ gesture: { type: 'key', keys: ['Escape'] } }]);
  });
});
