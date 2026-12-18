import { describe, expect, it } from 'vitest';
import { StepKind } from '../host/flow-record';
import { begin, finish, onImage, onQuiet, onStep, type Recording } from './flow-session';

const VIEWPORT = { w: 1280, h: 800 };
const click = (text: string, url = '/') => ({ kind: StepKind.Click, text, src: 'a.svelte:1:1', rect: { x: 1, y: 2, w: 3, h: 4 }, url });

function run(): Recording {
  let rec = begin('/', VIEWPORT);
  rec = onQuiet(rec, '/').rec;
  rec = onImage(rec, 0, 'data:home');
  rec = onStep(rec, click('Sign up'));
  const quiet = onQuiet(rec, '/signup');
  rec = onImage(quiet.rec, quiet.capture!, 'data:signup');

  return rec;
}

describe('flow session', () => {
  it('asks for a picture each time the page goes quiet after an action, and at the start', () => {
    const first = onQuiet(begin('/', VIEWPORT), '/');
    const acted = onQuiet(onStep(onImage(first.rec, 0, 'data:a'), click('Go')), '/next');

    expect([first.capture, acted.capture]).toEqual([0, 1]);
  });

  it('takes the viewport the page reports on its first quiet, not the one guessed at the start', () => {
    const first = onQuiet(begin('/', VIEWPORT), '/', { w: 1000, h: 600 });

    expect(first.rec.viewport).toEqual({ w: 1000, h: 600 });
    expect(onQuiet(onStep(onImage(first.rec, 0, 'a'), click('Go')), '/n', { w: 5, h: 5 }).rec.viewport).toEqual({ w: 1000, h: 600 });
  });

  it('asks for nothing when the page goes quiet with no action pending', () => {
    const first = onQuiet(begin('/', VIEWPORT), '/');

    expect(onQuiet(first.rec, '/').capture).toBeNull();
  });

  it('shows the page a click ends up on, not the one it left, when the page only moves later', () => {
    let rec = begin('/dashboard', VIEWPORT);
    rec = onQuiet(rec, '/dashboard').rec;
    rec = onImage(rec, 0, 'data:dash');
    rec = onStep(rec, click('Log out', '/dashboard'));
    const same = onQuiet(rec, '/dashboard');
    rec = onImage(same.rec, same.capture!, 'data:menu-closed');
    const moved = onQuiet(rec, '/login');
    rec = onImage(moved.rec, moved.capture!, 'data:login');

    const done = finish(rec, 'Logout', [])!;

    expect(done.flow.steps.map((step) => [step.kind, step.url])).toEqual([[StepKind.Click, '/dashboard'], [StepKind.Navigate, '/login']]);
    expect(done.images.map((image) => image.data)).toEqual(['data:dash', 'data:login']);
  });

  it('records a redirect that nobody asked for as a navigation', () => {
    const first = onQuiet(begin('/', VIEWPORT), '/');
    const redirected = onQuiet(onImage(first.rec, 0, 'data:a'), '/login');

    expect(redirected.capture).toBe(1);
    expect(redirected.rec.actions.at(-1)).toMatchObject({ kind: StepKind.Navigate, text: '/login' });
  });

  it('shows each action on the screen it was done in, then the screen it led to', () => {
    const done = finish(run(), 'Onboarding', []);

    expect(done?.flow.start).toBe('/');
    expect(done?.flow.viewport).toEqual(VIEWPORT);
    expect(done?.flow.steps.map((s) => [s.kind, s.label, s.url, s.image])).toEqual([
      ['click', "Click 'Sign up'", '/', 'onboarding/01.webp'],
      ['navigate', 'Go to /signup', '/signup', 'onboarding/02.webp']
    ]);
    expect(done?.flow.steps[0].box).toEqual({ x: 0.0008, y: 0.0025, w: 0.0023, h: 0.005 });
    expect(done?.flow.steps[1].box).toBeNull();
    expect(done?.images).toEqual([{ path: 'onboarding/01.webp', data: 'data:home' }, { path: 'onboarding/02.webp', data: 'data:signup' }]);
  });

  it('numbers the slug when the name is taken', () => {
    expect(finish(run(), 'Onboarding', ['onboarding'])?.flow.slug).toBe('onboarding-2');
  });

  it('keeps the typed value of an input action', () => {
    let rec = onImage(onQuiet(begin('/', VIEWPORT), '/').rec, 0, 'data:a');
    rec = onStep(rec, { ...click('Email'), kind: StepKind.Input, value: '••••' });
    const quiet = onQuiet(rec, '/');
    rec = onImage(quiet.rec, quiet.capture!, 'data:b');

    expect(finish(rec, 'F', [])?.flow.steps[0]).toMatchObject({ kind: 'input', label: "Type in 'Email'", value: '••••' });
  });

  it('is nothing when no action was recorded', () => {
    expect(finish(onImage(onQuiet(begin('/', VIEWPORT), '/').rec, 0, 'data:a'), 'F', [])).toBeNull();
  });

  it('drops an action that never got a screen to show it on', () => {
    let rec = onImage(onQuiet(begin('/', VIEWPORT), '/').rec, 0, 'data:a');
    rec = onStep(rec, click('One'));
    const quiet = onQuiet(rec, '/one');
    rec = onImage(quiet.rec, quiet.capture!, 'data:b');
    rec = onStep(rec, click('Two', '/one'));

    expect(finish(rec, 'F', [])?.flow.steps.map((s) => s.label)).toEqual(["Click 'One'", 'Go to /one']);
  });

  it('adds a scroll step, with its own picture, before an action on an element below the first screen', () => {
    let rec = begin('/', VIEWPORT);
    rec = onImage(onQuiet(rec, '/').rec, 0, 'data:top');
    rec = onStep(rec, { ...click('Prova Pro'), rect: { x: 100, y: 100, w: 120, h: 40 }, scroll: 1100 });
    const quiet = onQuiet(rec, '/signup');
    rec = onImage(quiet.rec, quiet.capture!, 'data:signup');

    const done = finish(rec, 'Pricing', []);

    expect(done?.flow.steps.map((s) => [s.kind, s.label, s.scroll ?? null])).toEqual([
      ['scroll', "Scroll to 'Prova Pro'", 1000],
      ['click', "Click 'Prova Pro'", null],
      ['navigate', 'Go to /signup', null]
    ]);
    expect(done?.flow.steps[1].box).toEqual({ x: 0.0781, y: 0.25, w: 0.0938, h: 0.05 });
    expect(done?.flow.steps.map((s) => s.image)).toEqual(['pricing/01.webp', 'pricing/02.webp', 'pricing/03.webp']);
    expect(done?.images).toEqual([{ path: 'pricing/01.webp', data: 'data:top' }, { path: 'pricing/03.webp', data: 'data:signup' }]);
  });

  it('adds no scroll step for an element on the first screen', () => {
    let rec = begin('/', VIEWPORT);
    rec = onImage(onQuiet(rec, '/').rec, 0, 'data:top');
    rec = onStep(rec, { ...click('Go'), rect: { x: 100, y: 100, w: 120, h: 40 }, scroll: 300 });
    const quiet = onQuiet(rec, '/next');
    rec = onImage(quiet.rec, quiet.capture!, 'data:next');

    const done = finish(rec, 'Go', []);

    expect(done?.flow.steps.map((s) => s.kind)).toEqual(['click', 'navigate']);
    expect(done?.flow.steps[0].box?.y).toBe(0.5);
  });
});
