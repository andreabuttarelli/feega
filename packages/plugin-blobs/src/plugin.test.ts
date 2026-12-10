import { describe, expect, it } from 'vitest';
import { createApi, type Port } from '@feega/plugin-api/client';
import { createPluginHost, type EditorPort } from '@feega/plugin-api/host';
import { parseManifest } from '@feega/plugin-api/manifest';
import { Control, OpKind, Place, type HostMessage, type Outcome, type PluginMessage, type Proposal, type Selection, type UiNode } from '@feega/plugin-api/protocol';
import manifest from '../feega-plugin.json';
import { Animation, DEFAULT_BLOB, GradientKind, dataOf, pathOf, type Blob } from './blob';
import { ANGLE, ANIMATION, BLUR, COLOUR, GRADIENT, IRREGULARITY, POINTS, SHUFFLE, SPEED, STOPS } from './controls';
import { Syntax, innerOf, svgOf } from './markup';
import { SECTION, START, blobsPlugin } from './plugin';

const AT = 'src/Hero.svelte:4:3';
const SOURCE = { file: 'src/Hero.svelte', line: 4, col: 3 };

const selectionOf = (blob: Blob | null, file = SOURCE.file): Selection => ({
  source: { ...SOURCE, file },
  component: null,
  tag: blob ? 'svg' : 'section',
  name: blob ? 'svg' : 'section',
  classes: '',
  rect: { x: 0, y: 0, width: 240, height: 240 },
  styles: {},
  attributes: blob ? Object.entries(dataOf(blob)).map(([name, value]) => ({ name, value })) : []
});

function load(initial: Selection | null, outcome: Outcome = { ok: true }) {
  const parsed = parseManifest({ ...manifest, permissions: manifest.permissions });
  if (!parsed.ok) {
    throw new Error(parsed.reason);
  }
  let selection = initial;
  const proposals: Proposal[] = [];
  const notes: string[] = [];
  let toHost: (m: PluginMessage) => void = () => undefined;
  let toPlugin: (m: HostMessage) => void = () => undefined;
  const editor: EditorPort = {
    selection: () => selection,
    project: async () => ({ typescript: true, publicDir: 'public', packages: {} }),
    sourceText: async () => null,
    propose: async (p) => (proposals.push(p), outcome),
    preview: () => undefined,
    fetch: async () => ({ status: 200, text: '' }),
    pickFile: async () => null,
    notify: (text) => notes.push(text)
  };
  const host = createPluginHost({
    editor,
    sandbox: () => ({ post: (m) => queueMicrotask(() => toPlugin(m)), listen: (h) => (toHost = h), close: () => undefined })
  });
  host.load(parsed.manifest, '');
  const port: Port = { post: (m) => queueMicrotask(() => toHost(m)), listen: (h) => (toPlugin = h) };
  blobsPlugin(createApi(port), () => 0.25);
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  const select = async (next: Selection | null) => {
    selection = next;
    host.selectionChanged(next);
    await settle();
  };
  const ui = () => host.ui(parsed.manifest.id, SECTION);
  const add = async (target: Selection | null, place: Place | null = null) => {
    host.menu(parsed.manifest.id, START, target?.source ?? null, place);
    await settle();
  };
  const control = async (id: string, value: string | number | boolean, live = false) => {
    host.control(parsed.manifest.id, SECTION, id, value, live);
    await settle();
  };
  return { settle, select, ui, add, control, proposals, notes, manifest: parsed.manifest };
}

const node = (tree: UiNode[], id: string) => tree.find((n) => 'id' in n && n.id === id);

const BLOB: Blob = { ...DEFAULT_BLOB, seed: 777 };

describe('manifest', () => {
  it('adds from the Add menu, shows controls only on its own svg, and asks for only what it uses', () => {
    const { manifest: m } = load(null);
    expect(m.contributions.addMenu).toEqual([{ id: START, title: 'Blob' }]);
    expect(m.contributions.rightBar).toEqual([{ id: SECTION, title: 'Blob', when: ['owned'] }]);
    expect(m.owns).toEqual(['attribute:data-blob']);
    expect([...m.grants].sort()).toEqual(['edit.attributes', 'edit.insert', 'selection']);
    expect(m.hosts).toEqual([]);
  });
});

describe('Add blob', () => {
  it('inserts one inline svg at the chosen place, with a seed from the random source', async () => {
    const { add, proposals } = load(null);
    await add(selectionOf(null), Place.Child);
    expect(proposals).toHaveLength(1);
    const [op] = proposals[0].ops;
    expect(op).toMatchObject({ kind: OpKind.Markup, at: AT, place: Place.Child });
    const markup = (op as { markup: string }).markup;
    expect(markup).toBe(svgOf({ ...DEFAULT_BLOB, seed: Math.floor(0.25 * 2 ** 32) }, Syntax.Html));
    expect(markup).toContain('data-blob="1"');
  });

  it('lets the editor choose the place when none is given', async () => {
    const { add, proposals } = load(null);
    await add(selectionOf(null));
    expect(proposals[0].ops[0]).toMatchObject({ place: Place.Auto });
  });

  it('writes JSX attribute names into a React file', async () => {
    const { add, proposals } = load(null);
    await add(selectionOf(null, 'src/Hero.tsx'));
    expect((proposals[0].ops[0] as { markup: string }).markup).toContain('stopColor=');
  });

  it('needs an element to add next to', async () => {
    const { add, proposals } = load(null);
    await add(null);
    expect(proposals).toHaveLength(0);
  });

  it('asks for no stylesheet rules until it is animated', async () => {
    const { add, proposals } = load(null);
    await add(selectionOf(null));
    expect(proposals[0].ops[0]).not.toHaveProperty('sheet');
  });

  it('tells the user when the project refuses', async () => {
    const { add, notes } = load(null, { ok: false, reason: 'no element there' });
    await add(selectionOf(null));
    expect(notes).toEqual(['no element there']);
  });
});

describe('the Properties section', () => {
  it('is empty when nothing, or something that is not a blob, is selected', async () => {
    const { select, ui } = load(null);
    await select(selectionOf(null));
    expect(ui()).toEqual([]);
  });

  it('shows shape, gradient and animation controls for a blob', async () => {
    const { select, ui } = load(null);
    await select(selectionOf(BLOB));
    const tree = ui();
    expect(node(tree, SHUFFLE)).toMatchObject({ type: Control.Button });
    expect(node(tree, POINTS)).toMatchObject({ type: Control.Slider, value: 6, min: 3, max: 12 });
    expect(node(tree, IRREGULARITY)).toMatchObject({ type: Control.Slider, value: 40 });
    expect(node(tree, GRADIENT)).toMatchObject({ type: Control.Select, value: 'linear' });
    expect(node(tree, STOPS)).toMatchObject({ type: Control.Select, value: '2' });
    expect(node(tree, `${COLOUR}1`)).toMatchObject({ type: Control.Colour, value: '#7c5cff' });
    expect(node(tree, `${COLOUR}2`)).toMatchObject({ type: Control.Colour, value: '#ff7ac8' });
    expect(node(tree, `${COLOUR}3`)).toBeUndefined();
    expect(node(tree, ANGLE)).toMatchObject({ type: Control.Slider, value: 135 });
    expect(node(tree, ANIMATION)).toMatchObject({ type: Control.Select, value: 'none' });
    expect(node(tree, BLUR)).toMatchObject({ type: Control.Slider, value: 0 });
  });

  it('shows the speed only when something moves, and a third colour only when there are three', async () => {
    const { select, ui } = load(null);
    await select(selectionOf(BLOB));
    expect(node(ui(), SPEED)).toBeUndefined();
    await select(selectionOf({ ...BLOB, animation: Animation.Drift, colors: ['#111111', '#222222', '#333333'] }));
    expect(node(ui(), SPEED)).toMatchObject({ type: Control.Slider, value: 5 });
    expect(node(ui(), `${COLOUR}3`)).toMatchObject({ value: '#333333' });
  });
});

const written = (proposal: Proposal) => ({
  attributes: proposal.ops.find((op) => op.kind === OpKind.Attributes) as { at: string; set: Record<string, string> },
  markup: proposal.ops.find((op) => op.kind === OpKind.Markup) as { at: string; place: Place; markup: string; sheet?: unknown }
});

describe('editing a blob', () => {
  it('writes the parameters as data attributes and the shape as the svg content, in one proposal', async () => {
    const { select, control, proposals } = load(null);
    await select(selectionOf(BLOB));
    await control(POINTS, 9);
    expect(proposals).toHaveLength(1);
    const { attributes, markup } = written(proposals[0]);
    const next = { ...BLOB, points: 9 };
    expect(attributes).toMatchObject({ at: AT, set: dataOf(next) });
    expect(markup).toMatchObject({ at: AT, place: Place.Content, markup: innerOf(next, Syntax.Html) });
    expect(markup.markup).toContain(pathOf(next));
  });

  it('shuffle gives a new seed and keeps the rest', async () => {
    const { select, control, proposals } = load(null);
    await select(selectionOf(BLOB));
    await control(SHUFFLE, true);
    const { attributes } = written(proposals[0]);
    expect(attributes.set['data-seed']).toBe(String(Math.floor(0.25 * 2 ** 32)));
    expect(attributes.set['data-points']).toBe('6');
  });

  it('changes the gradient kind, the angle and a colour', async () => {
    const { select, control, proposals } = load(null);
    await select(selectionOf(BLOB));
    await control(GRADIENT, GradientKind.Radial);
    await control(ANGLE, 200);
    await control(`${COLOUR}1`, '#00ff00');
    expect(proposals.map((p) => written(p).attributes.set)).toMatchObject([{ 'data-gradient': 'radial' }, { 'data-angle': '200' }, { 'data-colors': '#00ff00,#ff7ac8' }]);
  });

  it('goes from two colours to three with a middle one, and back keeping the ends', async () => {
    const { select, control, proposals } = load(null);
    await select(selectionOf(BLOB));
    await control(STOPS, '3');
    const three = written(proposals[0]).attributes.set['data-colors'].split(',');
    expect(three).toHaveLength(3);
    expect([three[0], three[2]]).toEqual(['#7c5cff', '#ff7ac8']);
    await control(STOPS, '2');
    expect(written(proposals[1]).attributes.set['data-colors']).toBe('#7c5cff,#ff7ac8');
  });

  it('animating brings the stylesheet rules with the markup', async () => {
    const { select, control, proposals } = load(null);
    await select(selectionOf(BLOB));
    await control(ANIMATION, Animation.Morph);
    const { markup } = written(proposals[0]);
    expect(markup.markup).toContain('<animate attributeName="d"');
    expect(markup.sheet).toMatchObject({ marker: '@keyframes feega-blob-drift' });
  });

  it('blur is written as a filter and is off by default', async () => {
    const { select, control, proposals } = load(null);
    await select(selectionOf(BLOB));
    await control(BLUR, 10);
    expect(written(proposals[0]).markup.markup).toContain('<feGaussianBlur stdDeviation="10"/>');
  });

  it('writes nothing while a slider is still being dragged, and shows the value', async () => {
    const { select, control, proposals, ui } = load(null);
    await select(selectionOf(BLOB));
    await control(POINTS, 10, true);
    expect(proposals).toHaveLength(0);
    expect(node(ui(), POINTS)).toMatchObject({ value: 10 });
    await control(POINTS, 10);
    expect(proposals).toHaveLength(1);
  });

  it('writes JSX into a React file', async () => {
    const { select, control, proposals } = load(null);
    await select(selectionOf(BLOB, 'src/Hero.tsx'));
    await control(POINTS, 8);
    expect(written(proposals[0]).markup.markup).toContain('stopColor=');
  });

  it('tells the user when the project refuses', async () => {
    const { select, control, notes } = load(null, { ok: false, reason: 'no global stylesheet found to hold the rules' });
    await select(selectionOf(BLOB));
    await control(ANIMATION, Animation.Drift);
    expect(notes).toEqual(['no global stylesheet found to hold the rules']);
  });

  it('writes nothing when a control is sent the value it already has', async () => {
    const { select, control, proposals } = load(null);
    await select(selectionOf(BLOB));
    await control(POINTS, 6);
    await control(`${COLOUR}1`, '#7c5cff');
    expect(proposals).toHaveLength(0);
  });

  it('ignores a control for something that is not a blob', async () => {
    const { select, control, proposals } = load(null);
    await select(selectionOf(null));
    await control(POINTS, 9);
    expect(proposals).toHaveLength(0);
  });
});
