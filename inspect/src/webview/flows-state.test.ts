import { describe, expect, it, vi } from 'vitest';
import { StepKind, type Flow, type FlowImage } from '../host/flow-record';
import { FlowMark, StepStatus, markOf, stepKey } from './flow-status';
import { RecordPhase, flowsState } from './flows-state.svelte';

const VIEWPORT = { w: 1280, h: 800 };
const click = { kind: StepKind.Click, text: 'Go', src: 'a.svelte:1:1', rect: null, url: '/' };

const complete = (saves: { flow: Flow; images: FlowImage[] }[]) => saves.filter((one) => one.images.length === one.flow.steps.length);

const acts = { ok: true, flat: false, shots: 0, signedIn: false, landing: undefined as string | undefined, hit: undefined as { x: number; y: number; w: number; h: number } | undefined, error: undefined as string | undefined, peeks: [] as object[], typed: [] as (string | undefined)[] };

function setup() {
  acts.ok = true;
  acts.flat = false;
  acts.shots = 0;
  acts.signedIn = false;
  acts.landing = undefined;
  acts.hit = undefined;
  acts.error = undefined;
  acts.peeks = [];
  acts.typed = [];
  const saved: { flow: Flow; images: FlowImage[] }[] = [];
  const record = vi.fn();
  const flows = flowsState({
    shot: async () => 'data:png',
    convert: async (png) => `${png}:webp`,
    usable: async (png) => png !== 'flat',
    record,
    save: (flow, images) => void saved.push({ flow, images }),
    saveLayout: () => undefined,
    signIn: async () => (acts.signedIn = true),
    driver: () => ({ open: async () => undefined, act: async (step) => {
      if (step.kind === 'peek') {
        return { ok: true, ...(acts.peeks.shift() ?? {}) };
      }
      acts.typed.push(step.value);

      return { ok: acts.ok, ...(acts.error ? { error: acts.error } : {}), url: acts.signedIn ? '/n' : acts.landing, hit: acts.hit };
    }, shot: async () => (acts.shots++, acts.flat ? 'flat' : 'data:png'), close: () => undefined })
  });

  return { flows, saved, record };
}

describe('flowsState', () => {
  it('records a click between two screens and saves it with its pictures', async () => {
    const { flows, saved, record } = setup();

    flows.start('/', VIEWPORT);
    await flows.quiet('/');
    flows.step(click);
    await flows.quiet('/next');
    flows.stop();
    const ok = flows.save('Onboarding');

    expect(ok).toBe(true);
    expect(record.mock.calls).toEqual([[true], [false]]);
    expect(saved[0].flow.steps.map((s) => s.label)).toEqual(["Click 'Go'", 'Go to /next']);
    expect(saved[0].images.map((i) => i.data)).toEqual(['data:png:webp', 'data:png:webp']);
    expect(flows.state.phase).toBe(RecordPhase.Idle);
  });

  it('ignores steps when it is not recording', async () => {
    const { flows } = setup();

    flows.step(click);
    await flows.quiet('/');

    expect(flows.state.rec).toBeNull();
  });

  it('cannot save a recording with no step', async () => {
    const { flows, saved } = setup();
    flows.start('/', VIEWPORT);
    await flows.quiet('/');
    flows.stop();

    expect(flows.save('Empty')).toBe(false);
    expect(saved).toEqual([]);
  });

  const flowOf = (slug: string): Flow => ({ name: slug, slug, start: '/', viewport: VIEWPORT, steps: [{ url: '/', kind: StepKind.Click, label: 'l', src: 'x', box: null, image: `${slug}/01.webp` }, { url: '/n', kind: StepKind.Navigate, label: 'n', src: null, box: null, image: `${slug}/02.webp` }] });

  it('keeps the test account the project documents', () => {
    const { flows } = setup();

    flows.show([], undefined, { email: 'demo@example.com', password: 'pw' });

    expect(flows.state.account).toEqual({ email: 'demo@example.com', password: 'pw' });
  });

  it('replays a flow, saves the refreshed pictures and passes every step', async () => {
    const { flows, saved } = setup();
    flows.show([{ flow: flowOf('f'), images: {} }]);

    await flows.replay('f');

    expect(Object.values(flows.state.results).map((r) => r.status)).toEqual([StepStatus.Passed, StepStatus.Passed]);
    expect(saved.at(-1)?.images.map((i) => i.path)).toEqual(['f/01.webp', 'f/02.webp']);
    expect(flows.state.replaying).toBeNull();
  });

  it('saves each picture as its step is taken, not only when the replay ends', async () => {
    const { flows, saved } = setup();
    flows.show([{ flow: flowOf('f'), images: {} }]);

    await flows.replay('f');

    expect(saved.length).toBeGreaterThan(1);
    expect(saved[0].images.map((i) => i.path)).toEqual(['f/01.webp']);
    expect(saved.at(-1)?.images.map((i) => i.path)).toEqual(['f/01.webp', 'f/02.webp']);
  });

  it('saves where the acted element stood on each refreshed picture', async () => {
    const { flows, saved } = setup();
    acts.hit = { x: 128, y: 80, w: 256, h: 40 };
    flows.show([{ flow: flowOf('f'), images: {} }]);

    await flows.replay('f');

    expect(saved.at(-1)?.flow.steps.map((s) => s.box)).toEqual([{ x: 0.1, y: 0.1, w: 0.2, h: 0.05 }, null]);
  });

  it('drops the box a step had when the replay does not find the element on the new picture', async () => {
    const { flows, saved } = setup();
    const box = { x: 0.3, y: 0.3, w: 0.1, h: 0.1 };
    const before = flowOf('f');
    before.steps[0].box = box;
    flows.show([{ flow: before, images: {} }]);

    await flows.replay('f');

    expect(saved.at(-1)?.flow.steps[0]).toMatchObject({ box: null, lost: true });
  });

  it('writes the menu a replay had to open into the flow as a step of its own', async () => {
    const { flows, saved } = setup();
    acts.peeks = [{ toggle: { src: 'nav.svelte:1:1', name: 'Menu' } }];
    flows.show([{ flow: flowOf('f'), images: {} }]);

    await flows.replay('f');

    expect(saved.at(-1)?.flow.steps.map((s) => s.label)).toEqual(["Open 'Menu'", 'l', 'n']);
    expect(saved.at(-1)?.flow.steps.map((s) => s.kind)).toEqual(['open', 'click', 'navigate']);
    expect(Object.values(flows.state.results)).toHaveLength(3);
  });

  it('does not touch the steps of a flow that has branches, which count on their numbers', async () => {
    const { flows, saved } = setup();
    acts.peeks = [{ toggle: { src: 'nav.svelte:1:1', name: 'Menu' } }];
    const branch = { ...flowOf('g'), from: { flow: 'f', step: 1 } };
    flows.show([{ flow: flowOf('f'), images: {} }, { flow: branch, images: {} }]);

    await flows.replay('f');

    expect(acts.peeks).toHaveLength(1);
    expect(saved.find((one) => one.flow.slug === 'f')?.flow.steps).toHaveLength(2);
  });

  it('does not keep a blank picture and names the step that shows it', async () => {
    const { flows, saved } = setup();
    acts.flat = true;
    flows.show([{ flow: flowOf('f'), images: {} }]);

    const report = await flows.replay('f');

    expect(saved.at(-1)?.images).toEqual([]);
    expect(report.error).toBe('Step 1 shows a blank page.');
  });

  it('retakes the picture of one step and leaves the others and the results alone', async () => {
    const { flows, saved } = setup();
    flows.show([{ flow: flowOf('f'), images: { 'f/01.webp': 'data:old' } }]);

    const report = await flows.retake('f', 1);

    expect(report).toEqual({ failure: null, error: null });
    expect(saved.at(-1)?.images).toEqual([{ path: 'f/02.webp', data: 'data:png:webp' }]);
    expect(acts.typed).toEqual([undefined]);
    expect(flows.state.results).toEqual({});
  });

  it('says why a retake gave no picture', async () => {
    const { flows, saved } = setup();
    acts.flat = true;
    acts.peeks = [{ hit: { x: 128, y: 80, w: 256, h: 40 } }];
    flows.show([{ flow: flowOf('f'), images: {} }]);

    const report = await flows.retake('f', 0);

    expect(report.error).toBe('Step 1 shows a blank page.');
    expect(saved).toEqual([]);
  });

  const retaken = (saved: { flow: Flow }[]) => saved.at(-1)!.flow.steps;
  const below = () => ({ ...flowOf('f'), steps: [{ url: '/', kind: StepKind.Scroll, label: 's', src: null, box: null, scroll: 2800, image: 'f/01.webp' }, { url: '/', kind: StepKind.Click, label: "Click 'Go'", src: 'x', box: { x: 0.5, y: 0.5, w: 0.1, h: 0.1 }, image: 'f/02.webp' }] });

  it('saves where the element stands now on a retaken picture', async () => {
    const { flows, saved } = setup();
    acts.peeks = [{ hit: { x: 128, y: 80, w: 256, h: 40 }, scrollY: 0 }];
    flows.show([{ flow: flowOf('f'), images: {} }]);

    await flows.retake('f', 0);

    expect(saved).toHaveLength(1);
    expect(retaken(saved)[0].box).toEqual({ x: 0.1, y: 0.1, w: 0.2, h: 0.05 });
  });

  it('scrolls to the element again and saves the new scroll on a retake', async () => {
    const { flows, saved } = setup();
    acts.peeks = [{ hit: { x: 128, y: 2000, w: 256, h: 40 }, scrollY: 2800 }, { hit: { x: 128, y: 200, w: 256, h: 40 }, scrollY: 4600 }];
    flows.show([{ flow: below(), images: {} }]);

    await flows.retake('f', 1);

    expect(retaken(saved).map((s) => s.kind)).toEqual(['scroll', 'click']);
    expect(retaken(saved)[0].scroll).toBe(4600);
    expect(retaken(saved)[1].box).toEqual({ x: 0.1, y: 0.25, w: 0.2, h: 0.05 });
  });

  it('drops the box and asks for a recheck when a retake cannot find the element', async () => {
    const { flows, saved } = setup();
    flows.show([{ flow: below(), images: {} }]);

    await flows.retake('f', 1);

    expect(retaken(saved)[1]).toMatchObject({ box: null, lost: true });
  });

  it('asks for a recheck even when the page without the element pictures blank', async () => {
    const { flows, saved } = setup();
    acts.flat = true;
    flows.show([{ flow: below(), images: {} }]);

    await flows.retake('f', 1);

    expect(retaken(saved)[1]).toMatchObject({ box: null, lost: true });
    expect(saved.at(-1)?.images).toEqual([]);
  });

  it('drops the box of the element a replay cannot find', async () => {
    const { flows, saved } = setup();
    acts.ok = false;
    const moved = flowOf('f');
    moved.steps[0].box = { x: 0.5, y: 0.5, w: 0.1, h: 0.1 };
    flows.show([{ flow: moved, images: {} }]);

    await flows.replay('f');

    expect(retaken(saved)[0]).toMatchObject({ box: null, lost: true });
  });

  it('gives a path to the pictures of a flow committed without any', async () => {
    const { flows, saved } = setup();
    const bare = flowOf('f');
    flows.show([{ flow: { ...bare, steps: bare.steps.map((step) => ({ ...step, image: '' })) }, images: {} }]);

    await flows.replay('f');

    expect(saved.at(-1)?.images.map((i) => i.path)).toEqual(['f/01.webp', 'f/02.webp']);
    expect(saved.at(-1)?.flow.steps.map((s) => s.image)).toEqual(['f/01.webp', 'f/02.webp']);
  });

  it('signs in with the test account when the replay lands on the login page, then replays again', async () => {
    const { flows, saved } = setup();
    acts.landing = '/login';
    flows.show([{ flow: flowOf('f'), images: {} }], undefined, { email: 'demo@example.com', password: 'pw' });

    await flows.replay('f');

    expect(acts.signedIn).toBe(true);
    expect(Object.values(flows.state.results).map((r) => r.status)).toEqual([StepStatus.Passed, StepStatus.Passed]);
    expect(complete(saved)).toHaveLength(1);
  });

  it('types the test account email and password where the recording masked them', async () => {
    const { flows } = setup();
    const masked = { ...flowOf('f') };
    masked.steps = [{ ...masked.steps[0], kind: StepKind.Input, value: '••••', name: 'Email' }, { ...masked.steps[0], kind: StepKind.Input, value: '••••', name: 'Password' }, masked.steps[1]];
    flows.show([{ flow: masked, images: {} }], undefined, { email: 'demo@example.com', password: 'pw' });

    await flows.replay('f');

    expect(acts.typed).toEqual(['demo@example.com', 'pw']);
  });

  it('leaves a masked phone field to the page so it picks a phone sample', async () => {
    const { flows } = setup();
    const masked = { ...flowOf('f') };
    masked.steps = [{ ...masked.steps[0], kind: StepKind.Input, value: '••••', name: 'Phone' }, masked.steps[1]];
    flows.show([{ flow: masked, images: {} }], undefined, { email: 'demo@example.com', password: 'pw' });

    await flows.replay('f');

    expect(acts.typed).toEqual(['••••']);
  });

  it('reports the reason a step failed with and marks it broken', async () => {
    const { flows } = setup();
    acts.ok = false;
    acts.error = "Form not sent: 'Email' is invalid";
    flows.show([{ flow: flowOf('f'), images: {} }]);

    const report = await flows.replay('f');

    expect(flows.state.results[stepKey('f', 0)]).toEqual({ status: StepStatus.Broken, reason: "Form not sent: 'Email' is invalid" });
    expect(report).toEqual({ failure: { index: 0, reason: "Form not sent: 'Email' is invalid" }, error: null });
  });

  it('leaves the login step broken when the project has no test account', async () => {
    const { flows } = setup();
    acts.landing = '/login';
    flows.show([{ flow: flowOf('f'), images: {} }]);

    await flows.replay('f');

    expect(acts.signedIn).toBe(false);
    expect(flows.state.results[stepKey('f', 0)]).toMatchObject({ status: StepStatus.Broken, login: true });
  });

  it('remembers the broken step and why', async () => {
    const { flows } = setup();
    acts.ok = false;
    flows.show([{ flow: flowOf('f'), images: {} }]);

    await flows.replay('f');

    expect(flows.state.results[stepKey('f', 0)]).toEqual({ status: StepStatus.Broken, reason: 'Element not found' });
    expect(flows.state.results[stepKey('f', 1)].status).toBe(StepStatus.NotRun);
  });

  it('asks for a recheck of the flows that pass through an edited page, until they are replayed', async () => {
    const { flows } = setup();
    flows.show([{ flow: flowOf('a'), images: {} }, { flow: { ...flowOf('b'), steps: [{ ...flowOf('b').steps[0], url: '/other', src: null }] }, images: {} }]);

    flows.touch(['src/routes/+page.svelte']);

    expect(flows.state.stale).toEqual(['a']);
    expect(markOf(flowOf('a'), flows.state.results, new Set(flows.state.stale))).toBe(FlowMark.Recheck);

    await flows.replay('a');

    expect(flows.state.stale).toEqual([]);
  });

  it('does not replay on its own when a page is edited', async () => {
    const { flows, saved } = setup();
    flows.show([{ flow: flowOf('a'), images: {} }]);

    flows.touch(['src/routes/+page.svelte']);

    expect(saved).toEqual([]);
    expect(flows.state.results).toEqual({});
  });

  it('reports the step a replay failed on and why', async () => {
    const { flows } = setup();
    acts.ok = false;
    flows.show([{ flow: flowOf('f'), images: {} }]);

    const report = await flows.replay('f');

    expect(report).toEqual({ failure: { index: 0, reason: 'Element not found' }, error: null });
  });

  it('reports a clean replay', async () => {
    const { flows } = setup();
    flows.show([{ flow: flowOf('f'), images: {} }]);

    expect(await flows.replay('f')).toEqual({ failure: null, error: null });
  });

  it('hands the running replay of the same flow to a second caller', async () => {
    const { flows, saved } = setup();
    flows.show([{ flow: flowOf('f'), images: {} }]);

    const [first, second] = await Promise.all([flows.replay('f'), flows.replayWhenFree('f')]);

    expect(second).toEqual(first);
    expect(complete(saved)).toHaveLength(1);
  });

  it('waits for another flow to finish before replaying', async () => {
    const { flows, saved } = setup();
    flows.show([{ flow: flowOf('a'), images: {} }, { flow: flowOf('b'), images: {} }]);

    await Promise.all([flows.replay('a'), flows.replayWhenFree('b')]);

    expect(complete(saved).map((one) => one.flow.slug)).toEqual(['a', 'b']);
  });

  it('says so when the flow is not on the map', async () => {
    const { flows } = setup();

    expect(await flows.replayWhenFree('ghost')).toEqual({ failure: null, error: 'No flow ghost on the Flows map.' });
  });
});
