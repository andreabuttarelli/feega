import { describe, expect, it } from 'vitest';
import { AgentProblemKind, FlowAudience, Reveal, boxOf, insertedFlow, isHeadlessStep, StepKind, flowFile, imagePath, labelOf, maskedValue, parseFlow, serializeFlow, slugOf, uniqueSlug, withImagePaths, type AgentFinding, type Flow } from './flow-record';

const flow = (): Flow => ({ name: 'Onboarding', slug: 'onboarding', start: '/', viewport: { w: 1280, h: 800 }, steps: [{ url: '/', kind: StepKind.Click, label: "Click 'Sign up'", src: 'src/routes/+page.svelte:4:3', box: { x: 0.1, y: 0.2, w: 0.25, h: 0.5 }, image: 'onboarding/01.webp' }] });

describe('slugOf', () => {
  it('lowercases and joins words with hyphens', () => {
    expect(slugOf('  New user  onboarding!! ')).toBe('new-user-onboarding');
  });

  it('keeps accents out and never returns an empty slug', () => {
    expect(slugOf('Città')).toBe('citta');
    expect(slugOf('???')).toBe('flow');
  });
});

describe('uniqueSlug', () => {
  it('numbers a slug that is taken', () => {
    expect(uniqueSlug('Onboarding', ['onboarding', 'onboarding-2'])).toBe('onboarding-3');
  });
});

describe('paths', () => {
  it('keeps a flow in a json file and its pictures in a folder of the same name', () => {
    expect(flowFile('onboarding')).toBe('.feega/flows/onboarding.json');
    expect(imagePath('onboarding', 0)).toBe('onboarding/01.webp');
    expect(imagePath('onboarding', 11)).toBe('onboarding/12.webp');
  });
});

describe('labelOf', () => {
  it.each([
    [StepKind.Click, 'Sign up', "Click 'Sign up'"],
    [StepKind.Submit, 'Create account', "Submit 'Create account'"],
    [StepKind.Input, 'Email', "Type in 'Email'"],
    [StepKind.Open, 'Menu', "Open 'Menu'"],
    [StepKind.Navigate, '/welcome', 'Go to /welcome']
  ])('%s', (kind, text, label) => {
    expect(labelOf(kind, text)).toBe(label);
  });

  it('shortens long text', () => {
    expect(labelOf(StepKind.Click, 'x'.repeat(80))).toBe(`Click '${'x'.repeat(39)}…'`);
  });

  it('falls back to the element when it has no text', () => {
    expect(labelOf(StepKind.Click, '  ', 'button')).toBe('Click button');
  });
});

describe('maskedValue', () => {
  it.each([
    [{ type: 'password', name: 'pw' }, 'secret'],
    [{ type: 'email', name: 'e' }, 'a@b.co'],
    [{ type: 'text', name: 'user_email' }, 'a@b.co'],
    [{ type: 'tel', name: 'p' }, '123'],
    [{ type: 'text', name: 'card-number' }, '4242']
  ])('masks %j', (field, value) => {
    expect(maskedValue(field, value)).toBe('••••');
  });

  it('keeps an ordinary value, shortened', () => {
    expect(maskedValue({ type: 'text', name: 'company' }, 'Acme')).toBe('Acme');
    expect(maskedValue({ type: 'text', name: 'company' }, 'a'.repeat(100))).toBe(`${'a'.repeat(59)}…`);
  });
});

describe('a flow file', () => {
  it('round trips', () => {
    expect(parseFlow(serializeFlow(flow()))).toEqual({ ...flow(), audience: FlowAudience.Human });
  });

  it('ends with a newline and uses two spaces, so it diffs well in git', () => {
    const text = serializeFlow(flow());

    expect(text.endsWith('\n')).toBe(true);
    expect(text).toContain('\n  "name": "Onboarding"');
  });

  it('keeps the value typed in a field', () => {
    const typed: Flow = { ...flow(), steps: [{ ...flow().steps[0], kind: StepKind.Input, value: 'Acme' }] };

    expect(parseFlow(serializeFlow(typed))).toEqual({ ...typed, audience: FlowAudience.Human });
  });

  it.each(['', 'nope', '{}', '{"name":"x","slug":"x","start":"/","viewport":{"w":1,"h":1},"steps":[{"url":1}]}', '{"name":"x","slug":"x","start":"/","viewport":{"w":1,"h":1},"steps":[{"url":"/","kind":"fly","label":"l","src":null,"box":null,"image":"i"}]}'])('refuses %s', (text) => {
    expect(parseFlow(text)).toBeNull();
  });
});

describe('a flow file from before pictures were required', () => {
  it('gets the picture path of every step that has none', () => {
    const old = JSON.parse(serializeFlow(flow()));
    delete old.steps[0].image;
    old.steps.push({ ...old.steps[0], image: '' });

    expect(parseFlow(JSON.stringify(old))?.steps.map((step) => step.image)).toEqual(['onboarding/01.webp', 'onboarding/02.webp']);
  });

  it('refuses a picture path that is not text', () => {
    const odd = JSON.parse(serializeFlow(flow()));
    odd.steps[0].image = 7;

    expect(parseFlow(JSON.stringify(odd))).toBeNull();
  });
});

describe('parseFlow and gestures', () => {
  const withGesture = (gesture: unknown) => parseFlow(JSON.stringify({ ...flow(), steps: [{ ...flow().steps[0], gesture }] }));

  it('keeps a gesture, also one this version does not know', () => {
    expect(withGesture({ type: 'pinch', scale: 2 })?.steps[0].gesture).toEqual({ type: 'pinch', scale: 2 });
  });

  it('refuses a gesture that is not one', () => {
    expect(withGesture('hover')).toBeNull();
    expect(withGesture({ type: 'key', keys: 'Escape' })).toBeNull();
    expect(withGesture({ type: 'drag', dx: 'far', dy: 0 })).toBeNull();
  });
});
