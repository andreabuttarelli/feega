import { describe, expect, it } from 'vitest';
import type { PluginApi } from '@feega/plugin-api/client';
import { parseManifest } from '@feega/plugin-api/manifest';
import { Control, OpKind, type Proposal, type Selection, type UiNode } from '@feega/plugin-api/protocol';
import manifest from '../feega-plugin.json';
import { postShaderPlugin } from './plugin';
import { MARKER } from './shader';

const picked = (attributes: Selection['attributes']): Selection => ({ source: { file: '.feega/boards/start-here/a.tsx', line: 4, col: 7 }, component: null, tag: 'canvas', name: 'canvas', classes: '', rect: { x: 0, y: 0, width: 1, height: 1 }, styles: {}, attributes });

function load() {
  let tree: UiNode[] = [];
  const proposals: Proposal[] = [];
  let choose: (next: Selection | null) => unknown = () => undefined;
  let turn: (id: string, value: string | number | boolean, live: boolean) => unknown = () => undefined;
  const api = {
    section: () => ({ render: async (next: UiNode[]) => void (tree = next), on: (heard: typeof turn) => (turn = heard) }),
    selection: { watch: (heard: typeof choose) => (choose = heard) },
    propose: async (label: string, ops: Proposal['ops']) => (proposals.push({ label, ops }), { ok: true }),
    notify: async () => undefined
  } as unknown as PluginApi;
  postShaderPlugin(api);

  return { tree: () => tree, proposals, choose: (next: Selection | null) => choose(next), turn: (id: string, value: string | number, live = false) => turn(id, value, live) };
}

describe('the shader of a post in the right bar', () => {
  it('has a manifest Feega accepts', () => {
    expect(parseManifest(manifest).ok).toBe(true);
  });

  it('shows the picture, speed, size and colours of the canvas picked, and nothing for other elements', async () => {
    const { choose, tree } = load();
    await choose(picked([{ name: MARKER, value: 'wave' }, { name: 'data-speed', value: '2' }]));

    expect(tree().map((node) => node.type)).toEqual([Control.Select, Control.Slider, Control.Slider, Control.Colour, Control.Colour, Control.Colour, Control.Colour]);
    expect(tree()[1]).toMatchObject({ value: 2 });

    await choose(picked([]));
    expect(tree()).toEqual([]);
  });

  it('writes one attribute when a knob is let go, not while it moves', async () => {
    const { choose, turn, proposals } = load();
    await choose(picked([{ name: MARKER, value: 'orb' }]));
    await turn('data-scale', 1.2, true);
    expect(proposals).toEqual([]);

    await turn('data-scale', 1.4);
    expect(proposals).toEqual([{ label: 'Shader', ops: [{ kind: OpKind.Attributes, at: '.feega/boards/start-here/a.tsx:4:7', set: { 'data-scale': '1.4' } }] }]);
  });
});
