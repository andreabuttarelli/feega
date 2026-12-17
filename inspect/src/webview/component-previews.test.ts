import { describe, expect, it } from 'vitest';
import type { ComponentRow } from '../host/component-list';
import { componentPreviews, type Saved } from './component-previews.svelte';
import type { Variant } from './prop-controls';

const row = (name: string): ComponentRow => ({ name, file: `src/${name}.jsx`, folder: '', uses: 0, examples: [] });
const variant = (label: string): Variant => ({ label, props: { kind: label } });

type Shots = Record<string, { png: string | null; variants?: Variant[] }>;

function setup(shots: Shots = {}) {
  const shot: string[] = [];
  const saved: [string, Saved][] = [];
  let paused = false;
  const previews = componentPreviews({
    shoot: async (r, v) => {
      shot.push(v ? `${r.name}:${v.label}` : r.name);
      const found = shots[r.name];

      return v ? { png: `png-${r.name}-${v.label}`, variants: [] } : { png: found ? found.png : `png-${r.name}`, variants: found?.variants ?? [] };
    },
    save: (r, entry) => saved.push([r.name, entry]),
    paused: () => paused
  });

  return { previews, shot, saved, pause: (value: boolean) => (paused = value) };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('componentPreviews', () => {
  it('shoots the wanted components one after the other and saves each', async () => {
    const { previews, shot, saved } = setup();

    previews.want(row('A'));
    previews.want(row('B'));
    await settle();

    expect(shot).toEqual(['A', 'B']);
    expect(saved).toEqual([['A', { png: 'png-A', variants: [] }], ['B', { png: 'png-B', variants: [] }]]);
    expect(previews.pngOf(row('A'))).toBe('png-A');
  });

  it('does not shoot a component that already has a preview', async () => {
    const { previews, shot } = setup();
    previews.seed([{ file: 'src/A.jsx', png: 'cached', variants: [], shots: {} }]);

    previews.want(row('A'));
    await settle();

    expect(shot).toEqual([]);
    expect(previews.pngOf(row('A'))).toBe('cached');
  });

  it('shoots a component once however often it is wanted', async () => {
    const { previews, shot } = setup();

    previews.want(row('A'));
    previews.want(row('A'));
    await settle();
    previews.want(row('A'));
    await settle();

    expect(shot).toEqual(['A']);
  });

  it('marks a component that cannot mount alone and does not retry it', async () => {
    const { previews, shot, saved } = setup({ A: { png: null } });

    previews.want(row('A'));
    await settle();
    previews.want(row('A'));
    await settle();

    expect(previews.failed(row('A'))).toBe(true);
    expect(shot).toEqual(['A']);
    expect(saved).toEqual([]);
  });

  it('waits while paused and goes on when resumed', async () => {
    const { previews, shot, pause } = setup();
    pause(true);

    previews.want(row('A'));
    await settle();
    expect(shot).toEqual([]);

    pause(false);
    previews.resume();
    await settle();

    expect(shot).toEqual(['A']);
  });

  it('drops a queued shot when the cached preview arrives', async () => {
    const { previews, shot, pause } = setup();
    pause(true);
    previews.want(row('A'));

    previews.seed([{ file: 'src/A.jsx', png: 'cached', variants: [], shots: {} }]);
    pause(false);
    previews.resume();
    await settle();

    expect(shot).toEqual([]);
    expect(previews.pngOf(row('A'))).toBe('cached');
  });
});

describe('component variants', () => {
  it('learns the variants of a component from its first shot', async () => {
    const { previews } = setup({ A: { png: 'x', variants: [variant('kind=a')] } });

    previews.want(row('A'));
    await settle();

    expect(previews.variantsOf(row('A'))).toEqual([variant('kind=a')]);
  });

  it('shoots a variant only when it is asked for, once, and saves it', async () => {
    const { previews, shot, saved } = setup({ A: { png: 'x', variants: [variant('kind=a')] } });
    previews.want(row('A'));
    await settle();

    previews.wantVariant(row('A'), variant('kind=a'));
    previews.wantVariant(row('A'), variant('kind=a'));
    await settle();

    expect(shot).toEqual(['A', 'A:kind=a']);
    expect(previews.variantPng(row('A'), variant('kind=a'))).toBe('png-A-kind=a');
    expect(saved.at(-1)).toEqual(['A', { png: 'png-A-kind=a', variant: variant('kind=a') }]);
  });

  it('shows the variant pictures that were cached without shooting again', async () => {
    const { previews, shot } = setup();
    previews.seed([{ file: 'src/A.jsx', png: 'x', variants: [variant('kind=a')], shots: { 'kind=a': 'cached-a' } }]);

    previews.wantVariant(row('A'), variant('kind=a'));
    await settle();

    expect(previews.variantPng(row('A'), variant('kind=a'))).toBe('cached-a');
    expect(shot).toEqual([]);
  });
});
