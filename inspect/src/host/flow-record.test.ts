import { describe, expect, it } from 'vitest';
import { AgentProblemKind, FlowAudience, Reveal, boxOf, insertedFlow, isHeadlessStep, NOTE_CHROME, NOTE_MAX_H, NoteTone, StepKind, flowFile, imagePath, labelOf, maskedValue, growNote, newNote, notesFile, parseFlow, parseNotes, resizeNote, serializeFlow, serializeNotes, slugOf, uniqueSlug, withImagePaths, type AgentFinding, type Flow } from './flow-record';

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
    expect(notesFile()).toBe('.feega/flows/notes.json');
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

describe('notes', () => {
  it('makes a note at a point, neutral by default', () => {
    expect(newNote('n1', { x: 100, y: 50 })).toEqual({ id: 'n1', x: 100, y: 50, w: 240, h: 160, text: '', tone: NoteTone.Neutral });
  });

  it('keeps a minimum size when resized', () => {
    expect(resizeNote(newNote('n1', { x: 0, y: 0 }), 10, 10)).toMatchObject({ w: 160, h: 112 });
  });

  it('round trips, and drops notes with an unknown colour', () => {
    const notes = [newNote('n1', { x: 1, y: 2 })];

    expect(parseNotes(serializeNotes(notes))).toEqual(notes);
    expect(parseNotes('[{"id":"n","x":0,"y":0,"w":1,"h":1,"text":"","tone":"purple"}]')).toEqual([]);
    expect(parseNotes('garbage')).toEqual([]);
  });
});

describe('growNote', () => {
  const note = newNote('n', { x: 0, y: 0 });

  it('keeps a note that already fits its text', () => {
    expect(growNote(note, 40)).toEqual(note);
  });

  it('grows the note to show text that would be clipped', () => {
    expect(growNote(note, 300).h).toBe(300 + NOTE_CHROME);
  });

  it('stops growing at the maximum, where the text scrolls', () => {
    expect(growNote(note, 5000).h).toBe(NOTE_MAX_H);
  });

  it('never shrinks a note the user made taller', () => {
    expect(growNote({ ...note, h: 400 }, 40).h).toBe(400);
  });
});

describe('withImagePaths', () => {
  it('gives every step without a picture its path and keeps the others', () => {
    const bare = flow();
    bare.steps = [{ ...bare.steps[0], image: '' }, { ...bare.steps[0], image: 'custom/x.webp' }, { ...bare.steps[0], image: '' }];

    expect(withImagePaths(bare).steps.map((step) => step.image)).toEqual(['onboarding/01.webp', 'custom/x.webp', 'onboarding/03.webp']);
  });
});

describe('boxOf', () => {
  const viewport = { w: 1000, h: 500 };

  it('turns a pixel rect into a fraction of the viewport', () => {
    expect(boxOf({ x: 100, y: 50, w: 200, h: 25 }, viewport)).toEqual({ x: 0.1, y: 0.1, w: 0.2, h: 0.05 });
  });

  it('keeps only the part of the element that is in view', () => {
    expect(boxOf({ x: 900, y: -20, w: 300, h: 70 }, viewport)).toEqual({ x: 0.9, y: 0, w: 0.1, h: 0.1 });
  });

  it('gives no box to an element that is out of view, empty, or unknown', () => {
    expect(boxOf({ x: 0, y: 900, w: 100, h: 20 }, viewport)).toBeNull();
    expect(boxOf({ x: 10, y: 10, w: 0, h: 20 }, viewport)).toBeNull();
    expect(boxOf(null, viewport)).toBeNull();
    expect(boxOf(undefined, viewport)).toBeNull();
    expect(boxOf({ x: 1, y: 1, w: 1, h: 1 }, { w: 0, h: 0 })).toBeNull();
  });
});

describe('parseFlow and boxes', () => {
  const raw = (step: object) => JSON.stringify({ name: 'F', slug: 'f', start: '/', viewport: { w: 1000, h: 500 }, steps: [{ url: '/', kind: 'click', label: 'Click', src: null, image: 'f/01.webp', ...step }] });

  it('reads the box of a step as it was saved', () => {
    expect(parseFlow(raw({ box: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 } }))?.steps[0].box).toEqual({ x: 0.1, y: 0.2, w: 0.3, h: 0.4 });
  });

  it('migrates a flow saved with a pixel rect to a box against its own viewport', () => {
    const [migrated] = parseFlow(raw({ rect: { x: 100, y: 50, w: 200, h: 25 } }))!.steps;

    expect(migrated.box).toEqual({ x: 0.1, y: 0.1, w: 0.2, h: 0.05 });
    expect('rect' in migrated).toBe(false);
  });

  it('gives a step with neither a rect nor a box no box, so its arrow keeps the card edge', () => {
    expect(parseFlow(raw({ rect: null }))?.steps[0].box).toBeNull();
    expect(parseFlow(raw({}))?.steps[0].box).toBeNull();
  });

  it('refuses a box that is not a fraction of the viewport', () => {
    expect(parseFlow(raw({ box: { x: 10, y: 0, w: 1, h: 1 } }))).toBeNull();
    expect(parseFlow(raw({ box: { x: 'a' } }))).toBeNull();
  });
});

describe('scroll steps', () => {
  it('labels a scroll after the element it brings into view', () => {
    expect(labelOf(StepKind.Scroll, 'Prova Pro')).toBe("Scroll to 'Prova Pro'");
  });

  it('keeps the scroll offset of a step', () => {
    const text = JSON.stringify({ name: 'F', slug: 'f', start: '/', viewport: { w: 1000, h: 500 }, steps: [{ url: '/', kind: 'scroll', label: 'Scroll', src: null, box: null, scroll: 640, image: 'f/01.webp' }] });

    expect(parseFlow(text)?.steps[0]).toMatchObject({ kind: StepKind.Scroll, scroll: 640 });
  });

  it('refuses a scroll offset that is not a number', () => {
    const text = JSON.stringify({ name: 'F', slug: 'f', start: '/', viewport: { w: 1000, h: 500 }, steps: [{ url: '/', kind: 'scroll', label: 'Scroll', src: null, box: null, scroll: 'far', image: 'f/01.webp' }] });

    expect(parseFlow(text)).toBeNull();
  });
});

describe('insertedFlow', () => {
  const step = (label: string, image: string) => ({ url: '/', kind: StepKind.Click, label, src: null, box: null, image });
  const base = (): Flow => ({ name: 'F', slug: 'f', start: '/', viewport: { w: 1, h: 1 }, steps: [step('a', 'f/01.webp'), step('b', 'f/02.webp')] });

  it('puts a step before the one it was found for, with a picture name no other step uses', () => {
    const found = insertedFlow(base(), [{ index: 1, step: { ...step('menu', ''), kind: StepKind.Open } }]);

    expect(found.steps.map((s) => s.label)).toEqual(['a', 'menu', 'b']);
    expect(found.steps.map((s) => s.image)).toEqual(['f/01.webp', 'f/03.webp', 'f/02.webp']);
  });

  it('numbers inserts as the replay did, so a later one lands after an earlier one', () => {
    const found = insertedFlow(base(), [{ index: 1, step: step('menu', '') }, { index: 3, step: step('tab', '') }]);

    expect(found.steps.map((s) => s.label)).toEqual(['a', 'menu', 'b', 'tab']);
  });

  it('says what a replay is allowed to add', () => {
    expect(Reveal.Step).not.toBe(Reveal.Hidden);
  });
});

describe('agent flows and findings', () => {
  const sampleFinding: AgentFinding = {
    step: 0,
    kind: AgentProblemKind.UnlabelledControl,
    message: 'Icon button has no accessible name',
    suggestion: 'Add aria-label',
    selector: 'button.close',
    route: '/checkout'
  };

  it('defaults audience to human when omitted in legacy flow files', () => {
    const parsed = parseFlow(serializeFlow(flow()));

    expect(parsed?.audience).toBe(FlowAudience.Human);
    expect(parsed?.findings).toBeUndefined();
  });

  it('round trips audience and findings', () => {
    const agentFlow: Flow = { ...flow(), audience: FlowAudience.Agent, findings: [sampleFinding] };

    expect(parseFlow(serializeFlow(agentFlow))).toEqual(agentFlow);
  });

  it('accepts findings without optional fields', () => {
    const minimal: AgentFinding = { step: 1, kind: AgentProblemKind.NoFeedback, message: 'Nothing changed after click' };
    const agentFlow: Flow = { ...flow(), audience: FlowAudience.Agent, findings: [minimal] };

    expect(parseFlow(serializeFlow(agentFlow))?.findings).toEqual([minimal]);
  });

  it('refuses unknown audience values', () => {
    const odd = JSON.stringify({ ...flow(), audience: 'robot' });

    expect(parseFlow(odd)).toBeNull();
  });

  it.each([
    'not-an-array',
    [{ step: -1, kind: AgentProblemKind.SilentError, message: 'x' }],
    [{ step: 0.5, kind: AgentProblemKind.SilentError, message: 'x' }],
    [{ step: 0, kind: 'unknown-kind', message: 'x' }],
    [{ step: 0, kind: AgentProblemKind.MissingStructure, message: 42 }],
    [{ step: 0, kind: AgentProblemKind.AmbiguousTarget, message: 'x', selector: 7 }],
    [{ step: 0, kind: AgentProblemKind.AmbiguousTarget, message: 'x', suggestion: false }],
    [{ step: 0, kind: AgentProblemKind.AmbiguousTarget, message: 'x', route: null }]
  ])('refuses invalid findings %j', (findings) => {
    const odd = JSON.stringify({ ...flow(), findings });

    expect(parseFlow(odd)).toBeNull();
  });
});

describe('headless MCP and API steps', () => {
  it('identifies tool and api steps as headless', () => {
    expect(isHeadlessStep({ kind: StepKind.Tool })).toBe(true);
    expect(isHeadlessStep({ kind: StepKind.Api })).toBe(true);
    expect(isHeadlessStep({ kind: StepKind.Click })).toBe(false);
    expect(isHeadlessStep({ kind: StepKind.Navigate })).toBe(false);
  });

  it('round trips tool and api steps with endpoint, detail, empty url and empty image', () => {
    const headless: Flow = {
      name: 'MCP Flow',
      slug: 'mcp-flow',
      start: '',
      viewport: { w: 1280, h: 800 },
      audience: FlowAudience.Agent,
      steps: [
        { url: '', kind: StepKind.Tool, label: 'Search docs', endpoint: 'feega_search', detail: 'Find matching entries', src: null, box: null, image: '' },
        { url: '', kind: StepKind.Api, label: 'Create issue', endpoint: 'POST /api/issues', detail: 'Persist the new ticket', src: null, box: null, image: '' }
      ]
    };

    expect(parseFlow(serializeFlow(headless))).toEqual(headless);
  });

  it('allows omitted url and image on tool and api steps in parseFlow', () => {
    const text = JSON.stringify({
      name: 'API Flow',
      slug: 'api-flow',
      start: '/api',
      viewport: { w: 1280, h: 800 },
      audience: FlowAudience.Agent,
      steps: [{ kind: StepKind.Api, label: 'Fetch users', endpoint: 'GET /api/users', src: null, box: null }]
    });

    const parsed = parseFlow(text);

    expect(parsed?.steps[0]).toEqual({ url: '', kind: StepKind.Api, label: 'Fetch users', endpoint: 'GET /api/users', src: null, box: null, image: '' });
  });

  it('keeps image empty for headless steps in withImagePaths', () => {
    const mixed: Flow = {
      name: 'Mixed',
      slug: 'mixed',
      start: '/',
      viewport: { w: 1280, h: 800 },
      steps: [
        { url: '/', kind: StepKind.Click, label: 'Open', src: null, box: null, image: '' },
        { url: '', kind: StepKind.Tool, label: 'Call tool', endpoint: 'run_job', src: null, box: null, image: '' }
      ]
    };

    expect(withImagePaths(mixed).steps.map((s) => s.image)).toEqual(['mixed/01.webp', '']);
  });
});
